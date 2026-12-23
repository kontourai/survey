# Hosted Review Card

`@kontourai/survey/review-card` renders a review card for **one unresolved
review item**. A signed-in host, such as a product's admin chat, embeds the card
so a person can say what they want done with the item. The card asks; the host
decides. Buttons post a *request*. The card records nothing, authorizes nothing,
and never reaches a decision writer.

The subpath is browser-safe and framework-neutral. It has no Node, MCP, or
network dependencies and no third-party imports, so it runs in a browser bundle
or on a server. Rendering returns an HTML string.

## Exports

```ts
import {
  renderHostedReviewCard,
  parseHostedReviewRequest,
  createHostedReviewReply,
  hostedReviewDecisionsFor,
  HOSTED_REVIEW_REQUEST_TOOL,  // "survey_review_request_decision"
  HOSTED_REVIEW_CARD_SANDBOX,  // "allow-scripts"
  type HostedReviewDecision,   // "accept" | "hold"
  type HostedReviewCardInput,
  type HostedReviewRequestExpectation,
  type HostedReviewRequest,
  type HostedReviewReplyOutcome,
  type HostedReviewReply,
} from "@kontourai/survey/review-card";
```

| Function | Contract |
| --- | --- |
| `renderHostedReviewCard({ item, binding, title?, allowedDecisions })` | Returns a self-contained HTML document as a string. `allowedDecisions` is a non-empty `readonly ("accept" \| "hold")[]` with no duplicates. Throws a `TypeError` when `binding` is not a lowercase v4 UUID, the item is resolved, or a decision is one the item cannot support. |
| `parseHostedReviewRequest(data, { item, binding, allowedDecisions })` | Returns `{ decision, itemName }` for the card's exact intent, or `null` for anything else. Throws a `TypeError` only when the expectation itself is invalid (a host bug). |
| `createHostedReviewReply(acceptedRequest, { recorded, message })` | Builds the JSON-RPC reply to post back into the card for a request the parser accepted. |
| `hostedReviewDecisionsFor(item)` | The decisions the item itself supports: `accept` with exactly one proposed value, `hold` with exactly one current value. Empty for a resolved item. |

An item is resolved, and refused, when `spec.candidateSetStatus` is `resolved`
or `rejected`, or when `status.reviewDecisionName` is set.

## Buttons

| Decision | Button | Shown when | Meaning for the host |
| --- | --- | --- | --- |
| `accept` | **Accept proposed value** | allowed, and the item has exactly one proposed value | accept-proposed |
| `hold` | **Keep current value** | allowed, and the item has exactly one current value | keep-current |

Buttons always appear in that order. There is no reject, could-not-confirm,
select, edit, or note control on the hosted card. An item with several proposed
values (a conflict) shows every value and offers at most **Keep current value**.
The person chooses between the proposed values in the full review.

Clicking a button disables both buttons and says, in a polite live region:
"You chose Accept proposed value. Confirm it outside this card; nothing is saved
until you do." The card then waits for the host's reply:

- A `recorded: false` reply (cancelled, refused, stale) shows "Not saved." and
  the host's message, then re-enables the buttons.
- A `recorded: true` reply shows the host's message and keeps the buttons
  disabled.

Opened outside a frame, the card disables its buttons and says to open it in
its host.

## What the card shows

The card shows the target, the current value, and the proposed value or values,
each with its source reference and excerpt. It also shows import notices that
affect the decision: excluded rival values, unreadable excluded entries, and
unverified excerpts. It keeps the presentation blind, with **no confidence, no
verifier result, and no producer rationale**. It needs no private metadata.
Every label, value, quote, title, and attribute is HTML-escaped. Control and
bidirectional-formatting characters are removed, so a value cannot reorder or
hide what the person reads. The card's
layout fits a 280px-wide frame without horizontal scrolling.

The card carries its own copy of the `@kontourai/ui` colors and follows the
viewer's light or dark setting. The host's theme does not reach into the frame.
In both modes the status and selected-button text keeps at least 4.5:1 contrast
on its tinted background.

The document carries its own Content-Security-Policy: `default-src 'none'`, with
the card's constant script and stylesheet allowed by SHA-256 hash only. There is
no `unsafe-inline`, and `connect-src`, `img-src`, `font-src`, `frame-src`,
`form-action`, and `base-uri` are all `'none'`. The card makes no network
request, loads no asset, and has no form. Per-item data reaches the page only
as escaped text and `data-*` attributes, never as script.

## The intent message

Each click posts exactly this to `window.parent`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "survey_review_request_decision",
    "arguments": {
      "binding": "6f1c2a4e-8b3d-4f7a-9c21-0d5e6b7a8c9f",
      "itemName": "public-directory-hours",
      "decision": "accept"
    }
  }
}
```

The message follows the MCP Apps guest-to-host `tools/call` shape so Apps-style
hosts can route it. The tool name is deliberately **not** `survey_review_decide`.
No Survey server registers `survey_review_request_decision`, and a host must
never forward the intent to `survey_review_decide` or to any other writer.

`parseHostedReviewRequest` accepts a message only if all of these hold:

- It has exactly the shape above, with no other property at any level. A field
  such as `actor`, `actorId`, `reviewerKind`, `userId`, `url`, `origin`,
  `candidateId`, `sessionId`, `version`, `note`, or `_meta` makes it `null`.
- Every level is a plain data object. Class instances, accessors, symbol keys,
  non-enumerable keys, inherited keys, and a smuggled `__proto__` are refused.
  The parser never invokes an accessor.
- `id` is a positive safe integer and `params.name` is
  `survey_review_request_decision`.
- `binding` equals the card's binding and `itemName` equals the item's
  `metadata.name`, compared exactly.
- `decision` is one the card was rendered with and the item supports.

The result is `{ decision, itemName }` and nothing else. The request carries no
identity, actor, URL, or candidate id, and the host must not look for one. The
host takes those from its own session and records.

## The binding

The host makes a fresh `binding` for each rendered card instance, for example
`crypto.randomUUID()`, and keeps it beside the card. It ties a request to the
card that sent it, so a stale card, or a card for another item, cannot be
mistaken for this one. The binding is opaque and is **never an auth
credential**. The card posts it with target origin `*`, because a sandboxed
frame cannot name its parent's origin. Do not derive it from a session, user,
or item id, and do not accept it as proof of anything.

## Host security obligations

A host that embeds the card owns every one of these steps:

1. **Frame it sandboxed.** Put the HTML in an `iframe` `srcdoc` with
   `sandbox="allow-scripts"` (`HOSTED_REVIEW_CARD_SANDBOX`). Never add
   `allow-same-origin`, `allow-forms`, `allow-popups`, or any navigation
   permission. The frame's origin is then opaque (`"null"`).
2. **Check the source.** Handle a `message` event only when
   `event.source === iframe.contentWindow` and `event.origin === "null"`.
   Ignore everything else.
3. **Parse strictly.** Pass `event.data` to `parseHostedReviewRequest` with the
   item, binding, and allowed decisions the card was rendered with. Drop a
   `null`. Never read anything else from the message.
4. **Confirm outside the card.** Ask the signed-in person to confirm, in the
   host's own UI and not in the frame. Name the item, the value that will result,
   and the action. A click in the card is not consent.
5. **Authorize.** Check that the signed-in person may make this decision on this
   item, using the host's own authentication and policy.
6. **Re-check the current version.** Load the item from the server and confirm
   it is still unresolved and unchanged since the card was rendered. Refuse a
   stale request.
7. **Write it yourself.** Record the decision through the host's own writer,
   which stamps the authenticated actor and the host-attested `reviewerKind`.
   See [Reviewer kind](./record-contracts.md#reviewer-kind) and
   [Server-owned review sessions](./consumer-integration-guide.md#server-owned-review-sessions).
8. **Reply.** Post `createHostedReviewReply(event.data, { recorded, message })`
   into the frame. Use `recorded: false` for a cancellation or refusal.
9. **Retire the card.** After a recorded decision, or when the item changes,
   discard the binding and render a new card with a fresh one if needed.

## Example

```ts
import {
  HOSTED_REVIEW_CARD_SANDBOX,
  createHostedReviewReply,
  hostedReviewDecisionsFor,
  parseHostedReviewRequest,
  renderHostedReviewCard,
} from "@kontourai/survey/review-card";

function mountReviewCard(container: HTMLElement, item: ReviewItem, version: string) {
  const binding = crypto.randomUUID();
  const allowedDecisions = hostedReviewDecisionsFor(item).filter(canDecide); // host policy
  if (allowedDecisions.length === 0) return;

  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", HOSTED_REVIEW_CARD_SANDBOX);
  frame.title = "Review card";
  frame.srcdoc = renderHostedReviewCard({ item, binding, allowedDecisions });
  container.append(frame);

  const expected = { item, binding, allowedDecisions };
  window.addEventListener("message", async (event) => {
    if (event.source !== frame.contentWindow || event.origin !== "null") return;
    const request = parseHostedReviewRequest(event.data, expected);
    if (!request) return;

    const confirmed = await confirmInHost(request, item);           // host UI, outside the frame
    const outcome = confirmed
      ? await recordDecision(request, version)                     // host authorizes, re-checks, writes
      : { recorded: false, message: "You cancelled." };
    frame.contentWindow?.postMessage(createHostedReviewReply(event.data, outcome), "*");
  });
}
```

## The standalone MCP server stays restricted

The stdio `survey-review-mcp` server authenticates nobody, so it cannot tell a
person from the agent driving its client. On a session attested
`reviewerKind: "human"` it is read-only:

- `survey_review_decide` refuses every decision and writes nothing.
- Queue and item text open with a read-only explanation, and the data carries
  `readOnly: true`.
- The MCP card shows the same explanation. It has no decision control, no
  conflict "Use this value" control, no note field, and no script that could
  post a decision.

It does not register `survey_review_request_decision`. No flag, environment
variable, or CLI option turns on human writing. Agent-attested and unattested
sessions keep their decision tools and card controls. See
[Review MCP](./review-mcp.md).
