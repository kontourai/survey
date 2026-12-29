/**
 * Standalone Survey Review Console — loopback HTTP server that serves the
 * existing Review Workbench UI wired to a session JSON file for real-time review.
 *
 * Routes:
 *   GET  /              HTML shell that mounts the workbench
 *   GET  /api/session   Current session state (snapshot + replayed events)
 *   POST /api/events    Append review session events to the stored log (same
 *                       validation as MCP server), compare-and-swap on the
 *                       revision the client last read
 *   GET  /api/stream    SSE stream: emits "update" events when the session file changes
 *   GET  /api/health    Health check
 *   GET  /dist/*        Compiled assets served from the dist tree (traversal-safe)
 */

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { mkdtempSync, rmSync, watch, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { readFile as readFileAsync } from "node:fs/promises";
import { resolve, join, dirname, extname, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

import {
  createServerReviewSessionRecord,
  currentSessionState,
  deriveServerReviewSessionApplyResult,
  type ServerReviewSessionRecord,
} from "../review-workbench/server-review-session.js";
import {
  buildReviewSessionEvents,
  buildReviewSessionResource,
  initialReviewQueueSessionState,
  type ReviewQueueSessionState,
} from "../review-workbench/review-queue-session.js";
import { reviewWorkbenchQueueExamples } from "../review-workbench/review-workbench-data.js";
import { attestReviewQueueExtraction, type ReviewQueueBinding } from "../review-workbench/queue-binding.js";
import type { ReviewWorkbenchResult, ReviewQueuePresentation } from "../review-workbench/review-workbench.js";
import type { ExtractionEnvelopeImport } from "../extraction-envelope.js";
import type { ReviewSessionEvent } from "../review-resource.js";
import {
  appendReviewSessionEvents,
  readReviewSessionFile,
  reviewSessionRevision,
  storedReviewSessionName,
  updateReviewSessionFile,
} from "../review-session-file.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ReviewConsoleServerOptions {
  /** Producer-owned display hints; independent of queue binding and application authority. */
  readonly presentation?: ReviewQueuePresentation;
  /** Absolute path to the session JSON file. */
  readonly sessionPath: string;
  /** TCP port. Defaults to 0 (OS-assigned). */
  readonly port?: number;
  /** Host to bind on. Must be a loopback address. Defaults to 127.0.0.1. */
  readonly host?: string;
  /** Producer-owned application. The binding must come from queue construction. */
  readonly producerApply?: {
    readonly binding: ReviewQueueBinding;
    /** Revalidate domain currency/authentication and apply idempotently under the producer's lock. */
    readonly apply: (input: ReviewConsoleApplyInput) => Promise<ReviewConsoleApplication>;
  };
}

export interface ReviewConsoleApplyInput {
  readonly record: ServerReviewSessionRecord;
  readonly events: readonly ReviewSessionEvent[];
  readonly results: readonly ReviewWorkbenchResult[];
  readonly revision: string;
}
export interface ReviewConsoleApplication {
  readonly reference: string;
  readonly summary: string;
}

export interface ReviewConsoleServerHandle {
  readonly url: string;
  readonly port: number;
  readonly host: string;
  close(): Promise<void>;
}

interface SessionFileContent {
  readonly session: unknown;
  readonly snapshot: ReviewQueueSessionState;
  readonly events: readonly ReviewSessionEvent[];
  /** The extraction import record the snapshot's items were built from, stored beside them. */
  readonly extractionImport?: ExtractionEnvelopeImport;
  readonly producerApplication?: ReviewConsoleApplication & { readonly revision: string };
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const SSE_DEBOUNCE_MS = 120;

const MIME: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".ts": "text/plain; charset=utf-8",
};

// ---------------------------------------------------------------------------
// Asset paths — resolved relative to this compiled module at runtime
// ---------------------------------------------------------------------------

/**
 * Resolve the dist/ directory that contains the compiled workbench assets.
 *
 * - When running from compiled output (dist/src/console/*.js): go up 2 levels
 *   to reach dist/.
 * - When running from TypeScript source (Playwright/ts-node, src/console/*.ts):
 *   go up 2 levels reaches repo root; add "dist" to find the compiled assets.
 *
 * We check by looking at the source-file extension: .ts = source context.
 */
function distRoot(): string {
  const thisFile = fileURLToPath(import.meta.url);
  const twoUp = resolve(dirname(thisFile), "..", "..");
  // If we're running from a TypeScript source file, add the "dist" segment.
  if (thisFile.endsWith(".ts")) {
    return join(twoUp, "dist");
  }
  return twoUp;
}

// ---------------------------------------------------------------------------
// Session file helpers
// ---------------------------------------------------------------------------

async function readSession(path: string): Promise<SessionFileContent> {
  return readReviewSessionFile<SessionFileContent>(path);
}

// ---------------------------------------------------------------------------
// SSE broadcaster
// ---------------------------------------------------------------------------

function createSseBroadcaster() {
  const clients = new Set<ServerResponse>();
  let closed = false;

  function add(res: ServerResponse): void {
    if (closed) {
      res.end();
      return;
    }
    clients.add(res);
    res.on("close", () => clients.delete(res));
  }

  function broadcast(event: string, data: string): void {
    const payload = `event: ${event}\ndata: ${data}\n\n`;
    for (const res of clients) {
      try {
        res.write(payload);
      } catch {
        clients.delete(res);
      }
    }
  }

  function close(): void {
    closed = true;
    for (const res of clients) res.end();
    clients.clear();
  }

  return { add, broadcast, close };
}

// ---------------------------------------------------------------------------
// File watcher with debounce + polling fallback
// ---------------------------------------------------------------------------

function watchSessionFile(
  sessionPath: string,
  onChange: () => void,
): () => void {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const schedule = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(onChange, SSE_DEBOUNCE_MS);
  };

  try {
    const watcher = watch(sessionPath, schedule);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      watcher.close();
    };
  } catch {
    // Polling fallback: check mtime every 500ms
    let lastMtime = 0;
    const interval = setInterval(() => {
      import("node:fs").then(({ stat }) => {
        stat(sessionPath, (_err, stats) => {
          if (!stats) return;
          const mtime = stats.mtimeMs;
          if (mtime !== lastMtime) {
            lastMtime = mtime;
            schedule();
          }
        });
      }).catch(() => undefined);
    }, 500);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(interval);
    };
  }
}

// ---------------------------------------------------------------------------
// Static file serving (traversal-safe)
// ---------------------------------------------------------------------------

/**
 * Serve a file from the dist directory tree.
 * The path is validated to prevent traversal out of distRoot.
 */
async function serveDistFile(
  distDir: string,
  pathname: string,
  res: ServerResponse,
): Promise<boolean> {
  // Strip the /dist/ prefix
  const relative = pathname.startsWith("/dist/") ? pathname.slice("/dist/".length) : null;
  if (!relative) return false;

  // Reject obviously dangerous segments before resolving
  const decoded = decodeURIComponent(relative);
  const parts = normalize(decoded).split(sep);
  if (parts.some((p) => p === ".." || p === ".")) {
    send(res, 404, "not found", "text/plain; charset=utf-8");
    return true;
  }

  const filePath = join(distDir, decoded);
  const resolvedFile = resolve(filePath);
  const resolvedRoot = resolve(distDir);

  // Confirm the resolved path is under distDir
  if (!resolvedFile.startsWith(resolvedRoot + sep) && resolvedFile !== resolvedRoot) {
    send(res, 404, "not found", "text/plain; charset=utf-8");
    return true;
  }

  try {
    const content = await readFileAsync(resolvedFile);
    const ct = MIME[extname(resolvedFile)] ?? "application/octet-stream";
    send(res, 200, content, ct);
  } catch {
    send(res, 404, "not found", "text/plain; charset=utf-8");
  }
  return true;
}

// ---------------------------------------------------------------------------
// HTML shell
// ---------------------------------------------------------------------------

function buildConsoleHtml(sessionPath: string, canApply: boolean): string {
  const escapedPath = sessionPath.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/'/g, "\\'");
  // workbench.js lives at dist/src/review-workbench/review-workbench.js relative to distRoot
  const workbenchJsPath = "/dist/src/review-workbench/review-workbench.js";
  const workbenchCssPath = "/dist/src/review-workbench/review-workbench.css";
  const tokensIndexPath = "/dist/src/review-workbench/vendor/kontourai-ui/tokens/index.css";

  return `<!doctype html>
<html lang="en" class="theme-survey">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Survey Review Console</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' rx='3' fill='%2319202a'/%3E%3Cpath d='M4 8.2 6.7 11 12 5' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E">
<link rel="stylesheet" href="${tokensIndexPath}">
<link rel="stylesheet" href="${workbenchCssPath}">
<style>
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body {
  font-family: var(--k-font-ui, "Hanken Grotesk", system-ui, sans-serif);
  background: var(--k-bg, #0a0e13);
  color: var(--k-text, #eef3f8);
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}
.console-topbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: var(--k-space-3) max(var(--k-space-4), (100% - 72rem) / 2);
  min-height: calc(var(--k-space-6) + var(--k-space-5));
  border-bottom: 1px solid var(--k-line, rgba(150,180,210,0.12));
  background: var(--k-panel, #111824);
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 50;
}
.console-topbar-logo {
  font-family: var(--k-font-ui);
  font-size: var(--k-text-md);
  color: var(--k-brand, #5ce0c6);
  letter-spacing: 0;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 6px;
}
.console-topbar-logo svg { flex-shrink: 0; }
.console-topbar-path {
  font-family: var(--k-font-mono, monospace);
  font-size: 11px;
  color: var(--k-text-muted, #aebccb);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  min-width: 0;
}
.console-topbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.theme-toggle {
  padding: 4px 10px;
  border: 1px solid var(--k-line-strong, rgba(150,180,210,0.22));
  border-radius: 6px;
  background: var(--k-panel-raised, #16202d);
  color: var(--k-text-muted, #aebccb);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 5px;
}
.theme-toggle:hover {
  border-color: var(--k-brand, #5ce0c6);
  color: var(--k-text, #eef3f8);
}
.connection-indicator {
  display: flex;
  align-items: center;
  gap: 5px;
  font-family: var(--k-font-mono, monospace);
  font-size: 10px;
  color: var(--k-text-faint, #75889d);
  padding: 3px 8px;
  border: 1px solid var(--k-line, rgba(150,180,210,0.12));
  border-radius: 999px;
}
.connection-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--k-positive, #34d399);
  transition: background 0.3s;
}
.connection-dot.disconnected {
  background: var(--k-negative, #ff6f6f);
}
.console-save-status {
  padding: 8px 16px;
  border-bottom: 1px solid var(--k-negative, #ff6f6f);
  background: var(--k-panel-raised, #16202d);
  color: var(--k-text, #eef3f8);
  font-size: 13px;
}
.console-save-status[data-state="success"] { border-color: var(--k-positive); }
.console-save-status[hidden] { display: none; }
#review-workbench {
  flex: 1;
  min-height: 0;
  container-type: inline-size;
  padding: var(--k-space-5) var(--k-space-4);
  background: var(--k-bg);
}
#review-workbench .workbench-shell { width: min(100%, 72rem); }
#review-workbench .review { box-shadow: none; background: transparent; border: 0; }
#review-workbench .rhead { padding: 0 0 var(--k-space-5); }
#review-workbench .queue-controls { padding-inline: 0; background: transparent; }
#review-workbench .fields { padding-inline: 0; }
@media (max-width: 36rem) {
  .console-topbar { flex-wrap: wrap; }
  .console-topbar-path { order: 3; flex-basis: 100%; }
  .console-topbar-actions { margin-left: auto; }
}
</style>
<!-- Apply persisted theme before first paint -->
<script>
(function () {
  try {
    var saved = localStorage.getItem("survey-console-color-scheme");
    if (saved === "light") document.documentElement.setAttribute("data-theme", "light");
  } catch (_) {}
}());
</script>
</head>
<body>
<header class="console-topbar" role="banner">
  <div class="console-topbar-logo">
    <svg class="product-mark" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Survey product mark">
      <circle cx="10" cy="10" r="5.5"/>
      <path d="M14 14 19.5 19.5"/>
      <path d="M7.6 9H12.4"/>
      <path d="M7.6 11.2H11.2"/>
    </svg>
    Survey Review Console
  </div>
  <div class="console-topbar-path" title="${escapedPath}">${escapedPath}</div>
  <div class="console-topbar-actions">
    <div class="connection-indicator" id="connection-indicator" role="status" aria-live="polite">
      <span class="connection-dot" id="connection-dot" aria-hidden="true"></span>
      <span id="connection-label">live</span>
    </div>
    <button class="theme-toggle" type="button" id="theme-toggle" aria-label="Toggle light/dark theme" data-testid="theme-toggle">
      <span class="theme-toggle-icon" aria-hidden="true">&#x2600;</span>
      <span class="theme-toggle-label">Light</span>
    </button>
  </div>
</header>
${canApply ? '<div style="display:flex;justify-content:flex-end;padding:8px 16px"><button type="button" id="apply-review" class="theme-toggle" disabled>Send review to workflow</button></div>' : ''}
<div id="console-save-status" class="console-save-status" role="alert" data-testid="console-save-status" hidden></div>
<main id="review-workbench" class="workbench survey-workbench-embed" data-testid="review-workbench"></main>
<script type="module">
import { mountReviewWorkbench, replayReviewSessionEvents, defaultReviewSessionName, buildReviewSessionEvents } from "${workbenchJsPath}";

// ---- persistence adapter: POST events to /api/events ----
// One store per mount, bound to the server revision the mount was built from.
// Each save sends only the workbench events of this mount that are not stored
// yet; the server appends them to the stored log, so reversals and note
// changes stay on record and decisions another writer stored (for example the
// MCP server) are kept. Saves are serialized so each one carries the revision
// the previous save produced. A save the server refuses (409 conflict or any
// other failure) is never kept as local truth: the console re-fetches the
// stored session, re-mounts from it and tells the reviewer once.
let saveChain = Promise.resolve();

function showSaveStatus(message, state = "error") {
  const el = document.getElementById("console-save-status");
  if (!el) return;
  if (message) {
    el.textContent = message;
    el.dataset.state = state;
    el.setAttribute("role", state === "success" ? "status" : "alert");
    el.hidden = false;
  } else {
    el.textContent = "";
    el.hidden = true;
  }
}

function createConsoleEventStore(baseRevision) {
  let revision = baseRevision;
  // Local events of this mount already appended to the stored log.
  let persistedCount = 0;
  // Set once a save from this mount is refused. Saves still queued from this
  // mount were built on the view the server just refused, and the page has
  // re-mounted from the stored session and told the reviewer: drop them
  // instead of reporting the same conflict again.
  let abandoned = false;

  async function refused(message) {
    abandoned = true;
    saveFailed = true;
    updateApplyButton();
    showSaveStatus(message + " Reload before sending the review, or retry the change.");
    await fetchAndMount();
  }

  async function persist(localEvents) {
    if (abandoned) return;
    const pending = localEvents.slice(persistedCount);
    if (pending.length === 0) return;
    let res;
    try {
      res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events: pending, baseRevision: revision }),
      });
    } catch (err) {
      console.error("[console] Failed to persist events:", err);
      await refused("Your last change was not saved: the console could not reach the server.");
      return;
    }
    if (res.ok) {
      const body = await res.json();
      if (typeof body.revision !== "string") throw new Error("Missing saved revision");
      revision = body.revision; currentRevision = revision;
      persistedCount = localEvents.length;
      saveFailed = false;
      showSaveStatus("");
      return;
    }
    if (res.status === 409) {
      await refused("Your last change was not saved because the session changed (another tab, reviewer or agent wrote to it). The console reloaded the current session.");
    } else {
      const body = await res.json().catch(() => ({}));
      await refused("Your last change was not saved (HTTP " + res.status + (body.error ? ": " + body.error : "") + "). The console reloaded the stored session.");
    }
  }

  return {
    // The mount state is already replayed from the stored log.
    load: () => undefined,
    save: (session, events) => {
      currentState = session;
      stateGeneration++;
      pendingSaveCount++;
      updateApplyButton();
      const localEvents = [...events];
      saveChain = saveChain.then(() => persist(localEvents)).catch(async () => {
        await refused("Your last change was not saved. The console reloaded the stored session.");
      }).finally(() => {
        pendingSaveCount--;
        updateApplyButton();
      });
      pendingSave = saveChain;
      return saveChain;
    },
  };
}

let activeItemName = null;
let currentRevision = null;
let applying = false;
let wasApplied = false;
let pendingSave = Promise.resolve();
let pendingSaveCount = 0;
let saveFailed = false;
let currentState = null;
let stateGeneration = 0;
let fetchGeneration = 0;
function updateApplyButton() {
  if (!applyButton) return;
  const complete = currentState?.items?.length > 0 && currentState.items.every(item => currentState.decisionsByItemName[item.metadata.name] !== undefined);
  applyButton.disabled = applying || wasApplied || pendingSaveCount > 0 || saveFailed || !currentRevision || !complete;
}
const applyButton = document.getElementById("apply-review");
applyButton?.addEventListener("click", async () => {
  if (applyButton.disabled || applying || !currentRevision) return;
  applying = true;
  applyButton.disabled = true;
  try {
    await pendingSave;
    const response = await fetch("/api/apply", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ baseRevision: currentRevision }),
    });
    const body = await response.json();
    showSaveStatus(response.ok ? body.application.summary : body.error, response.ok ? "success" : "error");
    await fetchAndMount();
  } catch { saveFailed = true; showSaveStatus("The review could not reach the workflow. Reload before trying again."); }
  finally { applying = false; updateApplyButton(); }
});

async function fetchAndMount() {
  const fetchBasis = ++fetchGeneration;
  const stateBasis = stateGeneration;
  try {
    const res = await fetch("/api/session");
    if (fetchBasis !== fetchGeneration || stateBasis !== stateGeneration) return;
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      if (fetchBasis !== fetchGeneration || stateBasis !== stateGeneration) return;
      currentRevision = null;
      updateApplyButton();
      showSaveStatus(body.error || ("The session could not be loaded (HTTP " + res.status + ")."));
      const root = document.getElementById("review-workbench");
      if (root) root.innerHTML = "";
      return;
    }
    const data = await res.json();
    if (fetchBasis !== fetchGeneration || stateBasis !== stateGeneration) return;
    const { snapshot, events, revision, extractionImport, presentation } = data;
    currentRevision = revision;
    wasApplied = Boolean(data.producerApplication);
    if (data.producerApplication) showSaveStatus(data.producerApplication.summary, "success");
    const state = events && events.length > 0
      ? replayReviewSessionEvents(snapshot, events)
      : snapshot;

    currentState = state;
    updateApplyButton();

    // Preserve active item selection across reloads
    if (activeItemName && state.items && state.items.some(i => i.metadata.name === activeItemName)) {
      state.activeItemName = activeItemName;
    }

    const root = document.getElementById("review-workbench");
    if (!root) return;

    mountReviewWorkbench(root, state, { hideApply: Boolean(applyButton), queuePresentation: presentation, eventStore: createConsoleEventStore(revision), ...(extractionImport ? { extractionImport } : {}) });
    if (wasApplied) root.querySelectorAll("button[data-item-name], input[data-item-name], textarea[data-item-name], select[data-item-name]").forEach(control => { control.disabled = true; });
  } catch (err) {
    if (fetchBasis !== fetchGeneration || stateBasis !== stateGeneration) return;
    currentRevision = null;
    currentState = null;
    updateApplyButton();
    showSaveStatus("The session could not be loaded. Reload before sending the review.");
    console.error("[console] Mount error:", err);
  }
}

// Track active item to restore after SSE refresh
document.addEventListener("click", (e) => {
  const row = e.target.closest("[data-item-name]");
  if (row) activeItemName = row.dataset.itemName;
});

// ---- SSE: refetch + re-render on change ----
function connectSse() {
  const sse = new EventSource("/api/stream");
  const dot = document.getElementById("connection-dot");
  const label = document.getElementById("connection-label");

  sse.addEventListener("open", () => {
    if (dot) dot.classList.remove("disconnected");
    if (label) label.textContent = "live";
  });
  sse.addEventListener("update", () => {
    if (pendingSaveCount === 0 && !applying) fetchAndMount();
  });
  sse.addEventListener("error", () => {
    if (dot) dot.classList.add("disconnected");
    if (label) label.textContent = "disconnected";
  });

  return sse;
}

// ---- Theme toggle ----
(function () {
  var toggle = document.getElementById("theme-toggle");
  if (!toggle) return;

  function currentScheme() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  function applyScheme(scheme) {
    if (scheme === "light") {
      document.documentElement.setAttribute("data-theme", "light");
      toggle.querySelector(".theme-toggle-label").textContent = "Dark";
      toggle.querySelector(".theme-toggle-icon").textContent = "☽";
      toggle.setAttribute("aria-label", "Switch to dark theme");
    } else {
      document.documentElement.removeAttribute("data-theme");
      toggle.querySelector(".theme-toggle-label").textContent = "Light";
      toggle.querySelector(".theme-toggle-icon").textContent = "☀";
      toggle.setAttribute("aria-label", "Switch to light theme");
    }
    try { localStorage.setItem("survey-console-color-scheme", scheme); } catch (_) {}
  }

  applyScheme(currentScheme());
  toggle.addEventListener("click", function () {
    applyScheme(currentScheme() === "light" ? "dark" : "light");
  });
}());

// Boot
await fetchAndMount();
connectSse();
</script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

function send(res: ServerResponse, status: number, body: string | Buffer, contentType: string): void {
  res.writeHead(status, { "content-type": contentType, "cache-control": "no-store" });
  res.end(body);
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  send(res, status, JSON.stringify(value, null, 2), "application/json; charset=utf-8");
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
    size += buffer.length;
    if (size > 2 * 1024 * 1024) throw new Error("Request body too large");
    chunks.push(buffer);
  }
  const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as unknown;
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Request body must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Request guards (kontourai/survey#281)
// ---------------------------------------------------------------------------

function hostnameOf(hostHeader: string): string | undefined {
  try {
    return new URL(`http://${hostHeader}`).hostname.replace(/^\[|\]$/g, "");
  } catch {
    return undefined;
  }
}

/**
 * The server binds to loopback only, but a browser page on another site can
 * still reach it through DNS rebinding (Host is the attacker's name) or a
 * cross-origin "simple request" (text/plain body, foreign Origin). Each guard
 * returns an error message, or undefined when the request passes.
 */
function hostGuard(req: IncomingMessage): string | undefined {
  const host = req.headers.host;
  const hostname = host ? hostnameOf(host) : undefined;
  return hostname && LOOPBACK_HOSTS.has(hostname) ? undefined : "Host must be a loopback address";
}

function originGuard(req: IncomingMessage, port: number): string | undefined {
  const origin = req.headers.origin;
  if (origin === undefined) return undefined;
  try {
    const parsed = new URL(origin);
    const originPort = parsed.port === "" ? "80" : parsed.port;
    const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
    if (parsed.protocol === "http:" && LOOPBACK_HOSTS.has(hostname) && originPort === String(port)) {
      return undefined;
    }
  } catch {
    // Unparseable (for example "null"): refuse below.
  }
  return "Cross-origin writes are not allowed";
}

function contentTypeGuard(req: IncomingMessage): string | undefined {
  const mediaType = (req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
  return mediaType === "application/json" ? undefined : "Content-Type must be application/json";
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function startReviewConsoleServer(
  options: ReviewConsoleServerOptions,
): Promise<ReviewConsoleServerHandle> {
  return startConsole(options, resolve(options.sessionPath));
}

async function startConsole(
  options: ReviewConsoleServerOptions,
  sessionLabel: string,
): Promise<ReviewConsoleServerHandle> {
  const host = options.host ?? "127.0.0.1";
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new Error("survey-review-console only serves loopback addresses");
  }

  const sessionPath = resolve(options.sessionPath);
  const producerApply = options.producerApply ? {
    binding: structuredClone(options.producerApply.binding),
    apply: options.producerApply.apply,
  } : undefined;
  const distDir = distRoot();
  const broadcaster = createSseBroadcaster();

  let listenPort = 0;
  let closing: Promise<void> | undefined;
  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    // A request still writing when close() runs can become idle after Node's
    // first sweep. Reap it once the response has finished and keep writes intact.
    res.once("finish", () => {
      if (closing) setImmediate(() => server.closeIdleConnections());
    });
    try {
      const hostError = hostGuard(req);
      if (hostError) {
        sendJson(res, 403, { error: hostError });
        return;
      }
      const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
      const pathname = url.pathname;

      // ---- Static dist assets ----
      if (pathname.startsWith("/dist/")) {
        await serveDistFile(distDir, pathname, res);
        return;
      }

      // ---- SSE ----
      if (pathname === "/api/stream" && req.method === "GET") {
        res.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache",
          "connection": "keep-alive",
          "x-accel-buffering": "no",
        });
        res.write("retry: 3000\n\n");
        broadcaster.add(res);
        return;
      }

      // ---- Session read ----
      if (pathname === "/api/session" && req.method === "GET") {
        const content = await readSession(sessionPath);
        // A queue that does not match the extraction import stored with it is
        // not served for review; one without a stored import is served, and the
        // workbench marks it unverified.
        const attestation = attestReviewQueueExtraction(content.snapshot.items, content.extractionImport);
        if (attestation.state === "diverges") {
          sendJson(res, 409, { error: attestation.message, queueAttestation: attestation.state });
          return;
        }
        sendJson(res, 200, {
          session: content.session,
          snapshot: content.snapshot,
          events: content.events,
          revision: reviewSessionRevision(content.events),
          state: currentSessionState(content.snapshot, content.events),
          ...(options.presentation ? { presentation: options.presentation } : {}),
          queueAttestation: attestation.state,
          ...(content.producerApplication ? { producerApplication: content.producerApplication } : {}),
          ...(content.extractionImport !== undefined ? { extractionImport: content.extractionImport } : {}),
        });
        return;
      }

      // ---- Events write (append) ----
      if (pathname === "/api/events" && req.method === "POST") {
        const originError = originGuard(req, listenPort);
        if (originError) {
          sendJson(res, 403, { error: originError });
          return;
        }
        const contentTypeError = contentTypeGuard(req);
        if (contentTypeError) {
          sendJson(res, 415, { error: contentTypeError });
          return;
        }

        const body = await readJsonBody(req);
        const incomingEvents = body.events as ReviewSessionEvent[];
        const baseRevision = body.baseRevision;

        if (!Array.isArray(incomingEvents)) {
          sendJson(res, 400, { error: "events must be an array" });
          return;
        }

        const outcome = await updateReviewSessionFile<SessionFileContent, { status: number; body: Record<string, unknown> }>(
          sessionPath,
          (content) => {
            const { snapshot, events: existingEvents } = content;
            const revision = reviewSessionRevision(existingEvents);
            if (content.producerApplication !== undefined) return { result: { status: 409, body: { error: "This review was sent to its workflow; open a new review session", revision } } };
            // This server authenticates nobody: any local client can post here, and
            // the events are stored now, before any producer-owned apply runs, so
            // that apply cannot protect them. Recording the post under a session
            // attested as human would stamp whoever posted as a person; a host that
            // authenticates the reviewer writes through its own ingress instead.
            if (snapshot.reviewerKind === "human") {
              return { result: { status: 403, body: { error: "This session is attested as a human reviewer's, and this console authenticates nobody. Decide it through a host that authenticates the reviewer, or open a session attested as an agent.", revision } } };
            }

            // Compare-and-swap: the appended events express decisions made on
            // the reviewer's view of the log, so they are only safe to append
            // when that view is the log that is stored right now.
            if (typeof baseRevision !== "string") {
              return { result: { status: 428, body: { error: "baseRevision is required: send the revision from GET /api/session", revision, eventCount: existingEvents.length } } };
            }
            if (baseRevision !== revision) {
              return { result: { status: 409, body: { error: "Session changed since it was read; reload and retry", revision, eventCount: existingEvents.length } } };
            }
            if (incomingEvents.length === 0) {
              return { result: { status: 422, body: { error: "events must contain at least one event to append", revision, eventCount: existingEvents.length } } };
            }

            // Append, never replace: the stored log stays a complete record of
            // reviewer intent (reversals and note changes included).
            const nextEvents = appendReviewSessionEvents(content, incomingEvents);
            const record = createServerReviewSessionRecord({
              sessionName: storedReviewSessionName(content),
              snapshot,
              eventCount: existingEvents.length,
              updatedAt: new Date(),
            });

            let issueMessages: string[];
            try {
              const applyResult = deriveServerReviewSessionApplyResult({
                record,
                events: nextEvents,
                requiredResolvedItems: "none",
                extractionImport: content.extractionImport,
              });
              issueMessages = applyResult.ok
                ? []
                : applyResult.issues.map((issue) => ("message" in issue ? issue.message : String(issue)));
            } catch (error) {
              issueMessages = [error instanceof Error ? error.message : String(error)];
            }
            if (issueMessages.length > 0) {
              return { result: { status: 422, body: { error: `Validation failed: ${issueMessages.join("; ")}` } } };
            }

            return {
              next: { ...content, session: content.session, snapshot, events: nextEvents },
              result: {
                status: 200,
                body: { ok: true, eventCount: nextEvents.length, revision: reviewSessionRevision(nextEvents) },
              },
            };
          },
        );

        sendJson(res, outcome.status, outcome.body);
        return;
      }

      // ---- Producer-owned workflow application ----
      if (pathname === "/api/apply" && req.method === "POST") {
        if (!producerApply) { sendJson(res, 404, { error: "No workflow application is configured" }); return; }
        const guardError = originGuard(req, listenPort) ?? contentTypeGuard(req);
        if (guardError) { sendJson(res, 403, { error: guardError }); return; }
        const body = await readJsonBody(req);
        const outcome = await updateReviewSessionFile<SessionFileContent, { status: number; body: Record<string, unknown> }>(sessionPath, async content => {
          const revision = reviewSessionRevision(content.events);
          if (typeof body.baseRevision !== "string") return { result: { status: 428, body: { error: "baseRevision is required" } } };
          if (body.baseRevision !== revision) return { result: { status: 409, body: { error: "Session changed since it was read; reload before sending it" } } };
          if (content.producerApplication !== undefined) return { result: { status: 409, body: { error: "This review was already sent to its workflow" } } };
          const record = createServerReviewSessionRecord({ sessionName: storedReviewSessionName(content), snapshot: content.snapshot, eventCount: content.events.length });
          try {
            const derived = deriveServerReviewSessionApplyResult({ record, events: content.events, binding: producerApply.binding, extractionImport: content.extractionImport, requiredResolvedItems: "all" });
            if (!derived.ok) return { result: { status: 422, body: { error: "Resolve every review item before sending it to the workflow" } } };
            const application = await producerApply.apply(structuredClone({ record, events: content.events, results: derived.results, revision }));
            if (!application || typeof application.reference !== "string" || !application.reference.trim() || application.reference.length > 2048 || typeof application.summary !== "string" || !application.summary.trim() || application.summary.length > 4096) throw new Error("Workflow returned an invalid application receipt");
            const stored = { reference: application.reference, summary: application.summary, revision };
            return { next: { ...content, producerApplication: stored }, result: { status: 200, body: { application: stored } } };
          } catch (error) {
            return { result: { status: 409, body: { error: error instanceof Error ? error.message : "Workflow refused this review" } } };
          }
        });
        sendJson(res, outcome.status, outcome.body);
        return;
      }

      // ---- Health ----
      if (pathname === "/health" && req.method === "GET") {
        sendJson(res, 200, { ok: true });
        return;
      }

      // ---- HTML shell (catch-all for GET) ----
      if (req.method === "GET" || req.method === "HEAD") {
        const html = buildConsoleHtml(sessionLabel, Boolean(producerApply));
        send(res, 200, html, "text/html; charset=utf-8");
        return;
      }

      send(res, 405, "method not allowed", "text/plain; charset=utf-8");
    } catch (error) {
      sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Browsers may open a spare connection without starting an HTTP request.
  // Node can leave these out of its idle keep-alive sweep during close().
  const connections = new Set<Socket>();
  server.on("connection", socket => {
    connections.add(socket);
    socket.once("close", () => connections.delete(socket));
  });
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, host, () => {
      server.off("error", reject);
      resolveListen();
    });
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Unable to determine server address");
  }
  listenPort = address.port;
  const stopWatcher = watchSessionFile(sessionPath, () => {
    broadcaster.broadcast("update", JSON.stringify({ ts: Date.now() }));
  });
  const normalizedHost = host === "::1" ? "[::1]" : host;
  const url = `http://${normalizedHost}:${address.port}/`;

  return {
    url,
    port: address.port,
    host,
    close: () =>
      closing ??= new Promise<void>((resolveClosed, reject) => {
        stopWatcher();
        broadcaster.close();
        server.close((err) => (err ? reject(err) : resolveClosed()));
        // Never interrupt a request that has started, including producer writes.
        for (const socket of connections) {
          if (socket.bytesRead === 0) socket.destroy();
        }
      }),
  };
}

// ---------------------------------------------------------------------------
// CLI entry point (called from bin/survey-review-console.mjs)
// ---------------------------------------------------------------------------

export async function runReviewConsole(args: string[]): Promise<void> {
  if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) {
    console.log("survey-review-console (--demo | --session <path>) [--port <number>]");
    console.log("Try --demo for a temporary review of a fictional listing. Use --session to save decisions in your own file.");
    return;
  }
  let sessionPath: string | undefined;
  let port: number | undefined;
  let demo = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--demo") {
      demo = true;
    } else if (arg === "--session") {
      const next = args[++i];
      if (!next || next.startsWith("--")) throw new Error("--session requires a path argument");
      sessionPath = next;
    } else if (arg === "--port") {
      const next = args[++i];
      if (!next) throw new Error("--port requires a number argument");
      const parsed = Number(next);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error(`--port must be an integer between 0 and 65535, got: ${next}`);
      }
      port = parsed;
    } else {
      throw new Error(`Unknown survey-review-console argument: ${arg}`);
    }
  }

  if (demo === Boolean(sessionPath)) {
    throw new Error("Choose --demo for a temporary example or --session <path> for a saved review.");
  }

  const handle = sessionPath
    ? await startReviewConsoleServer({ sessionPath, port: port ?? 4243 })
    : await startDemo(port);
  console.log(`Survey Review Console running at ${handle.url}`);
  if (sessionPath) {
    console.log(`Session file: ${resolve(sessionPath)}`);
    console.log("Press Ctrl+C to stop.");
  } else {
    console.log("Compare the fall hours, choose a value, then reload. Ctrl+C clears this example.");
  }

  process.on("SIGINT", () => {
    handle.close().then(() => process.exit(0)).catch(() => process.exit(1));
  });
  process.on("SIGTERM", () => {
    handle.close().then(() => process.exit(0)).catch(() => process.exit(1));
  });
}

async function startDemo(port?: number): Promise<ReviewConsoleServerHandle> {
  // Start from canonical examples. The default MCP session may contain saved decisions.
  const snapshot = initialReviewQueueSessionState(reviewWorkbenchQueueExamples.filter(item =>
    item.metadata.name === "public-directory-hours" || item.metadata.name === "public-directory-phone"));
  const events = buildReviewSessionEvents(snapshot);
  const session = buildReviewSessionResource(snapshot, events);
  const dir = mkdtempSync(join(tmpdir(), "survey-demo-"));
  const sessionPath = join(dir, "review.json");
  const cleanup = () => rmSync(dir, { recursive: true, force: true });
  try {
    writeFileSync(sessionPath, JSON.stringify({ session, snapshot, events }), { mode: 0o600 });
    const handle = await startConsole({
      sessionPath,
      port,
      presentation: {
        title: "What should families see in the fall listing?",
        context: "Compare the new hours and phone number with the source text. These example decisions stay local.",
      },
    }, "Demo · Cleared on exit");
    process.once("exit", cleanup);
    return handle;
  } catch (error) {
    cleanup();
    throw error;
  }
}
