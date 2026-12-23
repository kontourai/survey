/**
 * Shared HTML primitives for Survey's self-contained review cards: the MCP
 * review card (`survey-review-mcp`) and the hosted review card
 * (`@kontourai/survey/review-card`).
 *
 * Browser-safe by construction: no Node, MCP, or network dependencies, and no
 * imports at all. Every label, value, quote, and attribute that reaches HTML
 * goes through {@link escapeHtml}; data that reaches an inline script goes
 * through {@link escapeJsonInHtml}.
 */

/** Escapes text for HTML element content and double- or single-quoted attributes. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const UNSAFE_TEXT_CHARS_RE =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u0080-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u206f]/g;

/**
 * Removes control and bidirectional-formatting characters, so a value cannot
 * reorder or hide what a reviewer reads (or corrupt a terminal or protocol line).
 */
export function stripUnsafeTextChars(text: string): string {
  return text.replace(UNSAFE_TEXT_CHARS_RE, "");
}

/** JSON for an inline `<script>`: cannot close the script element or break a JS string literal. */
export function escapeJsonInHtml(value: unknown): string {
  return JSON.stringify(value)
    .replace(/&/g, "\\u0026")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * The cards' hand-written `--k-*` token block (dark default, light by
 * preference). Cards cannot load `@kontourai/ui`, so
 * `tests/ui-token-copies.test.ts` holds these literal values to the installed
 * package.
 */
export const REVIEW_CARD_TOKENS_CSS = `:root {
  color-scheme: dark;
  --k-bg: #0a0e13;
  --k-panel: #111824;
  --k-panel-raised: #16202d;
  --k-line: rgba(150,180,210,0.12);
  --k-line-strong: rgba(150,180,210,0.22);
  --k-text: #eef3f8;
  --k-text-muted: #aebccb;
  --k-text-faint: #75889d;
  --k-brand: #5ce0c6;
  --k-positive: #34d399;
  --k-caution: #f3b14b;
  --k-negative: #ff6f6f;
  --k-active: #7aa2ff;
  --k-radius-sm: 9px;
  --k-radius-md: 14px;
  --k-font-ui: "Hanken Grotesk",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
  --k-font-mono: "IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,monospace;
}
@media (prefers-color-scheme: light) {
  :root {
    color-scheme: light;
    --k-bg: #f5f4ef;
    --k-panel: #ffffff;
    --k-panel-raised: #fbfaf7;
    --k-line: rgba(36,40,46,0.12);
    --k-line-strong: rgba(36,40,46,0.20);
    --k-text: #202124;
    --k-text-muted: #5b626b;
    --k-text-faint: #6a707b;
    /* The dark brand (#5ce0c6) reads at ~1.6:1 on the light canvas; the eyebrow
       and source link use --k-brand as text, so light mode takes @kontourai/ui's
       survey light brand, retinted in 1.18 to clear 4.5:1. */
    --k-brand: #107e6d;
    --k-positive: #246e47;
    --k-caution: #854d00;
    --k-negative: #b62740;
    --k-active: #2858c2;
  }
}`;

/**
 * Layout and component rules both cards share. The value grid collapses to one
 * column below ~380px so a 280px-wide frame stays readable.
 */
export const REVIEW_CARD_BASE_CSS = `*,*::before,*::after{box-sizing:border-box}
body{margin:0;font-family:var(--k-font-ui);font-size:13px;background:var(--k-bg);color:var(--k-text);padding:14px}
h1{font-size:15px;font-weight:700;margin:0 0 4px;overflow-wrap:anywhere}
.eyebrow{font-family:var(--k-font-mono);font-size:10px;color:var(--k-brand);text-transform:uppercase;letter-spacing:.06em;margin:0 0 6px}
.meta{font-size:11px;color:var(--k-text-muted);margin:0 0 12px;display:flex;gap:10px;flex-wrap:wrap}
.progress{font-family:var(--k-font-mono);font-size:10px;color:var(--k-text-faint)}
.card-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:10px;margin-bottom:12px}
.card{background:var(--k-panel);border:1px solid var(--k-line);border-radius:var(--k-radius-sm);padding:10px;min-width:0}
.card-label{font-family:var(--k-font-mono);font-size:10px;color:var(--k-text-faint);text-transform:uppercase;letter-spacing:.06em;margin:0 0 4px}
.card.is-proposed .card-label{color:var(--k-active)}
.value{font-size:14px;font-weight:700;margin:0 0 6px;word-break:break-word}
.value pre{font-family:var(--k-font-mono);font-size:11px;margin:0;white-space:pre-wrap;word-break:break-word}
.conf{font-size:11px;color:var(--k-text-muted)}
.source-ref{font-size:10px;color:var(--k-brand);word-break:break-all;margin-top:4px}
.excerpt{font-size:11px;color:var(--k-text-faint);font-style:italic;margin-top:3px;word-break:break-word}
.divider{height:1px;background:var(--k-line);margin:12px 0}
.badge{display:inline-block;font-family:var(--k-font-mono);font-size:10px;padding:2px 7px;border-radius:4px;font-weight:600;letter-spacing:.04em}
.badge-pending{background:color-mix(in srgb,var(--k-active) 14%,transparent);color:var(--k-active)}
.badge-accept{background:color-mix(in srgb,var(--k-positive) 14%,transparent);color:var(--k-positive)}
.badge-hold{background:color-mix(in srgb,var(--k-caution) 14%,transparent);color:var(--k-caution)}
.badge-reject{background:color-mix(in srgb,var(--k-negative) 14%,transparent);color:var(--k-negative)}
.btn{padding:9px 4px;border:1px solid var(--k-line-strong);border-radius:var(--k-radius-sm);background:var(--k-panel-raised);color:var(--k-text-muted);font:inherit;font-size:12px;font-weight:600;cursor:pointer;transition:background .12s,color .12s,border-color .12s}
.btn:hover{background:var(--k-panel);border-color:var(--k-brand);color:var(--k-text)}
.btn:focus-visible{outline:2px solid var(--k-brand);outline-offset:2px}
.btn-accept:hover,.btn-accept.active{background:color-mix(in srgb,var(--k-positive) 16%,transparent);border-color:var(--k-positive);color:var(--k-positive)}
.btn-hold:hover,.btn-hold.active{background:color-mix(in srgb,var(--k-caution) 16%,transparent);border-color:var(--k-caution);color:var(--k-caution)}
.feedback{font-size:11px;color:var(--k-text-faint);margin-top:8px;min-height:16px}
.notice{font-size:11px;color:var(--k-caution);background:color-mix(in srgb,var(--k-caution) 12%,transparent);border-radius:var(--k-radius-sm);padding:7px 10px;margin:0 0 12px}`;

/** A value as card HTML: multi-line values keep their line breaks in a `<pre>`. */
export function cardValueHtml(valueText: string): string {
  return valueText.includes("\n") ? `<pre>${escapeHtml(valueText)}</pre>` : escapeHtml(valueText);
}

export interface CandidatePanelHtmlInput {
  readonly label: string;
  readonly valueText: string;
  readonly sourceText: string;
  readonly excerpt?: string;
  readonly proposed?: boolean;
  /** Already-escaped HTML attributes (leading space included), such as ` data-candidate-id="…"`. */
  readonly attributesHtml?: string;
  /** Already-built HTML placed after the value, such as a confidence line. Omit it for a blind card. */
  readonly afterValueHtml?: string;
  /** Already-built HTML placed last, such as a per-value control. */
  readonly footerHtml?: string;
}

/** One candidate's panel: label, value, source reference, and excerpt. */
export function candidatePanelHtml(input: CandidatePanelHtmlInput): string {
  return `<div class="card${input.proposed ? " is-proposed" : ""}"${input.attributesHtml ?? ""}>
    <div class="card-label">${escapeHtml(input.label)}</div>
    <div class="value">${cardValueHtml(input.valueText)}</div>
    ${input.afterValueHtml ?? ""}
    <div class="source-ref">${escapeHtml(input.sourceText)}</div>
    ${input.excerpt ? `<div class="excerpt">${escapeHtml(input.excerpt)}</div>` : ""}
    ${input.footerHtml ?? ""}
  </div>`;
}
