# v0.6.7 (2026-12-05) · 1 commit

## Features & Improvements

- **Five more web-cookie providers**, each usable with a pasted cookie or the browser login capture — no API key:

| id | provider | credential |
|---|---|---|
| `cg` | ChatGPT Web | `__Secure-next-auth.session-token` (image path only — upstream parks the chat path) |
| `cw` | Claude Web | `sessionKey` |
| `cpw` | Copilot Web | `_U` cookie |
| `kweb` | Kimi Web | `access_token` (protobuf chat frames) |
| `zw` | Z.ai Web | `token` (bearer) |

  `chatgpt-web` and `kimi-web` bring their own executors (the former rides the browser pool: obscura CDP + virtual display); Claude/Copilot/Z.ai speak plain HTTP through `DefaultExecutor`. Kimi's tool bridge uses this fork's `deepseekWebToolBridge.js` exports rather than upstream's shared helper, so `deepseek-web` keeps the API it already imports. Brand marks and icon aliases ship under `/public/providers`.

# v0.6.6 (2026-12-05) · 3 commits

## Features & Improvements

- **Gemini Free speaks tool calls**: the relay is text-only, so a client that sent `tools` got prose it could not execute. The schema now rides the system prompt with a trailing highest-priority reminder, and the reply's fence is parsed back into standard `tool_calls` (streamed as deltas or as one non-streaming message). Verified live against the relay: `tool_choice: auto` → `get_weather({"city":"Jakarta"})`, `finish_reason: tool_calls`.
- **Browser login capture for web-cookie providers**: "Login via Browser" now exists — a headed Chromium opens on the provider's login page with a persistent per-profile dir, and the cookie jar is harvested once the required keys appear. Wire-up: cookie guide (add-key modal + connections card), `/api/providers/web-login`. Verified live on this host: session starts, a real Chrome window opens, cancel resolves and the profile is pruned.
- **Catalogue sync from models.dev**: `npm run models:check` reports drift, `npm run models:sync` appends the missing ids. First run: `gemini-web` +22, `deepseek-web` +4.

## What Got Fixed?

- **`playwright-core` exposes no named exports under `import()`**: it is CJS, so `const { chromium } = await loadRuntimeDep(...)` was `undefined` and the capture died with `Cannot read properties of undefined (reading 'launchPersistentContext')`. The browser type is now read off `default` too.

# v0.6.5 (2026-12-05) · 9 commits

## Features & Improvements

- **Gemini Free (`gfree/`, anonymous)**: keyless Gemini chat. No cookie, no API key — the executor targets the public relay in front of `gemini.google.com` (the direct web endpoint 429s datacenter IPs), with presets 1–6, custom model ids, a default system prompt, web search and image parts. Installed models are passthrough, so a relay-side update needs no release. Verified end-to-end: `gfree/gemini-3.1-flash-lite` → `200`, content `pong`.
- **CCode (`ccode`, 17 models)**: one key for both wire formats (`/v1/chat/completions` and `/v1/messages`). The upstream free tier gates on the client name, so requests carry the official CCode User-Agent; per-provider header overrides still win. Free plans expose `-free` twins, so the seed list includes them.
- **Cookie format guide**: every web-cookie connect modal now shows the exact cookie name/value shape and a copy button.
- **Bulk edit parity**: custom models and API keys can be edited across a selection (patch + rename), matching what single-row create offers.
- **Model editor search**: filter custom routes by callable name, target model, or vendor.

## What Got Fixed?

- **DeepSeek Web routed reasoner aliases as the default model type**: `deepseek-reasoner` / `r1` / `think` ids now map to `model_type: expert` instead of `default`.
- **The quick tunnel ignored the real port**: `enableTunnel()` fell back to a hard 20128, so a standalone run on any other PORT got a tunnel pointed at a dead origin (502 on every public request). It now forwards `process.env.PORT`, and a slow public alias no longer fails the enable when the tunnel's own hostname answers.
- **A real cloudflared exit was masked as "killed"**: the intentional-kill flag was armed even with nothing to kill, so the next spawn's genuine failure was reported as an intentional stop.
- **Dashboard chat console 404'd on every send**: BasicChat posts to `/api/dashboard/chat/completions`, which did not exist. The route now bridges a dashboard session to the real `/v1` pipeline (SSE, model resolution, combo rotation) instead of a second thinner implementation.

# v0.6.4 (2026-12-05) · 1 commit

## Features & Improvements

- **FreePI Web Search (`fpsearch`)**: a keyless webSearch provider riding FreePI's MCP endpoint (`https://api.freepi.ai/mcp/web`) — JSON-RPC `tools/call` with no auth header, so it needs no connection row at all. Aliases `freepi-search` and `fp-search` resolve to it. The MCP tool answers a numbered plain-text list, so its normalizer parses titles/URLs/snippets out of that text and drops the leading "untrusted web content" note. Verified live: `POST /v1/search {"model":"fpsearch"}` → 200 with 3 real results.

## What Got Fixed?

- **Re-authorising the same FreePI account appended a duplicate connection**: when `/me/stats` was down the old flow returned `{}`, so the row landed with no email — the dedup key — and no later login could ever match it. Those rows showed as "connected but not detected" with the quota split across copies.
  - `mapOwner`/`mapTokens` now fall back to the token's stable JWT `sub` (`freepi-user-<sub>`) and record `identitySource: handle | jwt-sub`; `/me/stats` is retried 3×/6s instead of 2×/4s.
  - `createProviderConnection` derives identity from JWT claims centrally, and matches legacy email-less OAuth rows on the provider handle/subject, adopting the derived email so the next login dedupes normally.
  - The OAuth callback now returns `reused` plus the connection `email`/`displayName`, so the modal can tell "already connected" from "nothing happened".

# v0.6.3 (2026-12-05) · 1 commit

## What Got Fixed?

- **Background token refresh retried dead connections every 5 minutes**: a connection whose grant can never succeed (no refresh URL for the provider, `invalid_grant`, revoked token) has an already-expired access token, so it stayed permanently "due" and every tick logged the same failure. `checkAndRefreshToken` returns credentials even when the upstream refused the grant, so "did anything actually change?" is now the success signal; a connection that comes back unchanged is backed off for 30 minutes (in-memory, so a restart retries immediately). `selectConnectionsNeedingRefresh` stays a pure function — the cooldown is applied in the tick.

# v0.6.2 (2026-12-05) · 2 commits

## What Got Fixed?

- **Provider test for FreePI / JetBrains always failed with `Cannot read properties of undefined (reading 'toString')`**: `customTest` handlers were registered in `OAUTH_TEST_CONFIG` but `testOAuthConnection()` never called them, so OAuth connections fell through to the generic probe with an undefined `config.url`. The tester now dispatches to `customTest` first; FreePI answers `valid: true` from a real 1-token completion (~950ms).
- **`npm start` ignored its own `--port 20128` and bound `:3000`** in the packaged layout: the wrapper hands control to the Next standalone server, which only reads `PORT` from the environment and never parsed argv. `custom-server.js` now promotes `--port` / `-p` / `--port=N` to `PORT` before starting.
- **Server bound one LAN address instead of `0.0.0.0`**: Git Bash exports `HOSTNAME=<machine name>`, which Next resolved to a single interface, so `127.0.0.1` answered nothing. A `HOSTNAME` that equals `os.hostname()` is now dropped as shell noise.

# v0.6.1 (2026-12-05) · 1 commit

## What Got Fixed?

- **`/v1/models` hung past every client timeout**: the listing probed every OpenAI/Anthropic-compatible provider's own `/models` endpoint one after another (5s timeout each; a real install carries ~20 of them), and the per-provider live catalogue resolvers were awaited sequentially inside the listing loop. One unreachable host — or a handful — held the whole reply open, so `GET /v1/models`, `GET /v1/models/{kind}` and `GET /v1/models/{provider}/{model}` produced `HTTP 000` while `/api/health` and chat kept answering (they never enter this path).
  - Compatible `/models` probes now run concurrently behind a single 4s deadline and the result is reused inside the loop.
  - Live catalogue resolvers resolve once, concurrently, with a 6s deadline each.
  - The no-auth free-provider catalogue ceiling dropped from 15s (20s server ceiling) to 4s (5s ceiling).
  - Every listing call is wrapped in a 10s deadline that falls back to the static registry list, and `skipDynamicFetch` (the internal recursive call) no longer touches the network at all.

# v0.6.0 (2026-12-05) · 4 commits

## Features & Improvements

- **FreePI Provider (`fp/`, 29 models)**:
  - Registry entry (`open-sse/providers/registry/freepi.js`) with the free unlimited tier (Particle-1, DeepSeek V4.1 Flash, GLM 5.3 Flash, DeepSeek V4 Flash) and the paid catalogue behind it; alias `fp`, `authModes: ["oauth", "apikey"]`.
  - Queue-aware executor (`open-sse/executors/freepi.js`): upstream allows exactly one in-flight request per token, so requests are admitted through a per-token queue with a reserved slot, wait and release; a full queue answers `429` with an honest `Retry-After`, a `426` version rejection lifts `x-client-version` and retries once, and a `403 ads_required` runs the launch/impression handshake then retries.
  - DSML tool-call scrubber (`open-sse/utils/dsmlToolCalls.js`) converts the upstream's inline DSML dialect (piped `calls` / `invoke` / `parameter` blocks) into OpenAI `tool_calls` before the response leaves the handler.
  - Device-code GitHub OAuth (`src/lib/oauth/providers/freepi.js`): the mandatory `/auth/consent` call runs inside `requestDeviceCode` (a session without consent can only ever answer `403`), and the server-side `retry_after` back-off survives to the poll loop on both ends.
  - **Conversation pinning** (`src/sse/services/conversationAffinity.js`): FreePI binds a thread to one account upstream, so pins are kept for 24h, persisted to the `kv` table (scope `conversationAffinity`) and rehydrated at boot. `auth.js` lets a pin win over the rotation strategy, `chat.js` derives the thread key for freepi only, drops a stale pin on `403 belongs to another free-pi account` and retries the next account without cooling the current one down. Persist writes are throttled to one per minute per key.
  - Usage and telemetry: `open-sse/services/usage/freepi.js`, `GET /api/providers/freepi/stats` and `GET /api/v1/freepi/stats` expose per-account queue pressure (running / waiting / reserved / queue depth) plus daily credits, tokens and requests when `/me/stats` accepts the token.
  - Connection test is a 1-token chat completion (`probeFreePi`), because `/me` and `/me/stats` answer `401 invalid or expired token` for CLI tokens even while chat completions succeed.

- **JetBrains AI / Grazie Provider (`jb/`, gpt-6-luna)**:
  - Registry entry (`open-sse/providers/registry/jetbrains.js`): `gpt-6-luna`, 1.05M context, free unlimited on the Grazie Lite license; aliases `jb`, `grazie`, `junie`.
  - Executor (`open-sse/executors/jetbrains.js`) scrubs the requests upstream rejects outright: `max_tokens` → `max_completion_tokens`, `temperature` other than 1, `top_p` / `stop` / `logprobs` / `modalities`, Responses-API leftovers, empty tool arrays, and the `content: null` turns coding agents send. Tools force `reasoning_effort: "none"`.
  - Login is authorization-code PKCE on the fixed loopback port **62345** (the only redirect `junie-cli` accepts): `startJetbrainsProxy` / `registerJetbrainsSession` / `GET poll-status` in `src/lib/oauth/utils/server.js` + `src/app/api/oauth/[provider]/[action]/route.js`, with a copy-the-callback-URL receipt page when the port is unreachable.
  - The `id_token` is exchanged for a grazie-lite license JWT at connect time and on every refresh (`refreshJetBrainsToken` in `open-sse/services/tokenRefresh/providers.js`), so chat keeps working after the initial login expires.

## What Got Fixed?

- **Connect FreePI failed before asking for a device code**: `/authorize` returned `flowType: "device_code"`, but the OAuth modal's `deviceCodeProviders` list had no `freepi` entry, so the dialog stopped with "Provider freepi uses device-code login but is not wired in the OAuth modal device-code list". Added to both the client list and the device/poll PKCE exception lists on the server.
- **FreePI login could earn a hard rate limit**: the upstream asks for back-off with `retry_after` instead of `slow_down`; the value is now carried through `pollForToken` → `/poll` → the modal's interval (capped at 60s) instead of being dropped.
- **Rotation ignored thread ownership**: a `403 belongs to another free-pi account` used to cool the account down and still fail the turn. It now drops the stale pin, excludes that account for this request only, and tries the next one — verified end-to-end with two linked accounts (A serves turns 1-3, A disabled → failover to B, A re-enabled → the thread stays on B).
- **Request-scoped errors were treated as account failures**: `checkFallbackError` now returns `retryOther` for `lock: false` rules, so conversation-ownership, `model_requires_credits`, `image_input_not_allowed` and queue-timeout responses rotate to the next account instead of sitting in a cooldown.

# v0.5.421 (2026-11-13) · 3 commits

## Features & Improvements

- **Proxy Pool Auto Check**:
  - Added an Auto Check bar on `/dashboard/proxy-pools` with a toggle, interval presets (5/10/15/30/60 minutes), an **Active only** switch, a **Run Now** button, and the last sweep summary (alive / dead / disabled).
  - Server-side scheduler (`src/shared/services/proxyPoolAutoCheck.js`) chains its next tick only after a sweep settles, probes with bounded concurrency (`CONCURRENCY = 4`) and a 6s timeout, and skips inactive pools by default. It is off unless enabled and the module loads on demand.
  - A pool is disabled only after two consecutive failed sweeps (`failCount`), so a network blip does not take a healthy proxy out of rotation; any success resets the counter.
  - New `GET/POST /api/proxy-pools/auto-check` route exposes status, configuration, and manual triggering. Settings live in `settingsRepo` (`proxyAutoCheckEnabled`, `proxyAutoCheckIntervalMinutes`, `proxyAutoCheckActiveOnly`).

## What Got Fixed?

- **Proxy pools page crashed with `ReferenceError: Select is not defined`**: the interval selector was added without importing `Select` from the shared components. A guard test now fails when a JSX component tag used on that page is not imported.
- **Proxy probes could hang a sweep**: `testProxyUrl` awaited `dispatcher.close()`, which waits for in-flight sockets and can block forever on a half-open tunnel (same failure the harvester hit in v0.5.416). The dispatcher is now destroyed immediately, and each auto-check probe is wrapped in a hard timeout so one wedged socket cannot stall the cycle.
- **Stale auto-check status in the UI**: the scheduler used to clear `running` before publishing `lastRunAt`, so a poll could see `running=false` with an old result and the page waited a full slow interval. The result is now published first, and the page does one short follow-up fetch when a sweep finishes.
- **ZCode Start Plan claim now actually provisions the plan**:
  - `checkAndClaimZcodeStartPlan` used to run the 4-step warm-up GETs and then only read `billing/balance`, so it could never activate anything — every attempt ended with `ZCode Start Plan not active for this account after handshake.`
  - It now performs the real `POST /api/v1/zcode-plan/billing/claim` (preferring the start-plan entry returned by `billing/preview`, falling back to `zcode-v3-start-plan-0817`), re-reads balance to confirm activation, and treats `code: 1003` as already-claimed success.
  - Aliyun challenge (`code: 3007`) is surfaced as `captchaRequired` / `verifyRequired`, and the claim modal now tells the user to open **Buka ZCode Web Claim**, finish verification, then retry.
  - Captcha headers (`X-Aliyun-Captcha-Verify-Param`, `X-Aliyun-Captcha-Verify-Region`) are forwarded on the claim POST.

# v0.5.420 (2026-11-12) · 2 commits

## Features & Improvements

- **ZCode & GLM Coding Plan Feature Parity (Ported from xrouter)**:
  - **Start Plan Handshake Activation**: Added 4-step handshake activation (`zcode-v3-start-plan-0817` providing 8M free tier tokens: 3M GLM-5.3 + 5M GLM-5.3-Flash) via `open-sse/services/usage/glm.js` and dedicated one-click UI button.
  - **1-Click Auto Claim with Aliyun Traceless Captcha**: Integrated Aliyun Web SDK Traceless Captcha engine (`SceneId: "11xygtvd"`, `prefix: "no8xfe"`) into the ZCode Web Bridge (`/api/usage/[connectionId]/zcode-bridge`), allowing browser-based 1-click bonus/gift claim without manual slider interaction.
  - **Event Gift Card & Quota Disambiguation**: Enhanced GLM and ZCode usage balances to accurately display promotional token grants (e.g. 500M Weekend Build / 300M Global Build) alongside daily Start Plan quotas without dictionary key collision or quota suppression.
  - **GLM Rate Limit Reset Cards**: Added full support for querying and redeeming GLM rate limit reset cards (`FIVE_HOUR` and `WEEK`) with localStorage recovery state (`9router:resetCardPending:`) and interactive redemption modal.
  - **Unified ZCodeExecutor Routing**: Routed `glm` and `glm-cn` through `ZCodeExecutor` with automatic fallback to standard OpenAI-compatible transport for plain API key accounts without ZCode session tokens.
  - **New Endpoints**: Added `/api/usage/[connectionId]/glm-claim` (preview, claim, and multi-connection sync) and `/api/usage/[connectionId]/glm-reset-cards`, while upgrading `/api/providers/glm/bonus` to scan the full ZCode family.

# v0.5.415 (2026-11-11) · 5 commits

## Features & Improvements

- **Configurable API Key Prefix**:
  - Key Prefix input integrated into the **Create API Key** modal with sk- placeholder fallback and automatic hyphen appending.
- **Pure Frosted Glass Backdrop for Modals**:
  - Restored clear frosted acrylic blur across modals without opaque black background tinting.
- **DeepAI Free Tier Badges**:
  - Added official green **FREE** badge and tier detection across all DeepAI models.
- **OpenCode CLI Mode Singleton Daemon**:
  - Persistent singleton daemon (`opencode serve`) running in temporary workspace with session caching, reducing latency to ~1.5s with zero 429 blocks and hidden background processes.
- **Packaging & Wreq-JS Native Bindings**:
  - Standalone bundle includes native prebuilt bindings (`@wreq-js/binding-win32-x64-msvc`) for error-free OpenCode TLS connections.

# v0.5.407 (2026-11-11) · 5 commits

## Features & Improvements

- **Sky Blue Tab Favicon & Cyan Default Theme**:
  - Replaced the default orange browser tab favicon (`public/favicon.svg`) with a clean sky blue gradient (`#38bdf8` → `#0284c7`).
  - Set the default base theme color to Cyan (`#06B6D4` / `rgb(6, 182, 212)`) across color scale, aurora glow, selection highlights, and preset fallbacks for fresh installations.
- **Sidebar & Footer Typography Branding ("9Router Proxy xd")**:
  - Updated sidebar navigation heading to display "9Router Proxy xd", styling "xd" with monospace Consolas font (`font-family: Consolas, monospace`).
  - Synchronized footer brand display with matching typography.
- **Quick Category & Provider Filter Strip in Model Selector**:
  - Integrated horizontal filter pills directly below the search bar in `ModelSelectModal` (matching xrouter).
  - Enables instant single-click filtering across `All`, `Combos`, `Custom`, or specific providers with brand icons and live model counts.
  - Aligned batch selection actions (Select All / Deselect All) to operate on the active category filter.
- **Opaque Backdrop for Model Group Sticky Headers**:
  - Fixed background transparency issue where scrolling model cards overlapped and collided with sticky provider headers in `ModelSelectModal`.
  - Added dedicated `.model-group-header` styling with solid dark background (`rgba(14, 18, 27, 0.98)`), acrylic blur (`backdrop-filter: blur(20px)`), and subtle bottom divider to ensure 100% text clarity during scroll.
- **Update Notification Command Standardization**:
  - Changed update command on update notifications and `UPDATER_CONFIG` to `npm install -g 9router-xd@latest`.

# v0.5.401 (2026-11-10) · 3 commits

## Features & Improvements

- **Theme Mode Persistence (Dark & Glass Mode Persistence Fix)**:
  - Fixed an issue where selecting solid `dark` mode was reverted back to `glass` upon page reload due to hardcoded theme fallback in `settingsRepo.js` (`mergeWithDefaults`).
  - Added full bidirectional synchronization in SQLite settings repo, `localStorage` (`themeMode` and `theme`), and inline layout bootstrap scripts so the chosen mode stays strictly intact across restarts and refreshes.

- **Elevated Glass Overlays & High-Contrast Readability (Modals, Dropdowns, Menus)**:
  - Resolved low-contrast bleed-through where background controls (e.g. time range filters, dashboard cards, topology images) showed through floating dialogs and dropdown menus in `glass` mode.
  - Applied deep-frosted glass backgrounds (`linear-gradient(145deg, rgba(18, 22, 32, 0.90), rgba(10, 14, 22, 0.96))`), heavy acrylic blur (`backdrop-filter: blur(28px) saturate(190%)`), and primary specular highlight borders to all `[role="dialog"]`, `[aria-modal="true"]`, `BellMenu`, and `HeaderMenu` containers.
  - Boosted contrast of primary text (`#f8fafc`), muted metadata (`#94a3b8`), and destructive menu action buttons (`#f87171` text with subtle red ambient tint on hover).
  - Enhanced modal scrim darkening (`--color-scrim: rgba(5, 8, 14, 0.65)`) to eliminate background visual noise during modal focus.

- **Non-Blocking Notification Bell & Background Page Scrolling**:
  - Replaced the full-screen transparent blocking overlay (`fixed inset-0 z-40`) in `BellMenu` with an outside `pointerdown` listener.
  - Allows simultaneous fluid mouse-wheel and touch scrolling of the underlying page and the notification list itself while the notification menu remains open and follows its header trigger.

- **Harmonized Non-Flat Color System (Primary, Secondary, Semantic & Glass Aurora)**:
  - Extended dynamic theme styling beyond flat monochromes to provide rich visual depth, elevation layering, and cohesive color theory across the entire dashboard.
  - Dynamically computes energetic complementary/analogous secondary color (`--color-secondary`, `--color-secondary-hover`, `--color-secondary-rgb`) via HSL hue rotation (`+38°`) in `themeStore.js` whenever the theme accent color is changed.
  - Introduced multi-tier semantic status tokens (success, warning, danger, info) with soft translucent backgrounds (`*-bg`), high-contrast foregrounds (`*-fg`), and crisp borders (`*-border`) to avoid flat utility hacks.
  - Overhauled web background for `.dark.glass` into a multi-layered aurora mesh combining dynamic primary blooms, harmonic secondary flares, and ambient mood lights with obsidian charcoal depth.
  - Updated ReactFlow topology nodes (`ProviderNode`, `RouterNode`) with semi-transparent frosted glass cards (`bg-surface/50 backdrop-blur-md`), ambient primary glow on active state, and inner top-hairline highlight.
  - Harmonized data charts (`UsageChart`, `TopModelsChart`, `ProviderBarChart`) to consume dynamic theme primary, secondary, and semantic tokens with sleek non-flat linear gradients and glowing progress indicators.

- **Custom Topology Map Backdrop & Dim Intensity Control**:
  - Added custom backdrop support for the provider topology map in `ThemeModal` (`TopologyBackdropPicker`).
  - Supports image uploads up to 8MB with iterative client-side `<canvas>` compression ladder (downscaling to ≤ 1600px edge, quality reduction to 0.5, WebP with JPEG fallback) capped strictly at `< 600 KB` (`MAX_TOPO_CHARS`) to remain lightweight in memory, SQLite, and network transfers.
  - Supports direct public image URLs with CSS injection validation (`isTopologyBg`).
  - Added Dim Backdrop Intensity slider (`0%` - `100%`) with tonality icon for dimming the backdrop behind nodes.
  - Isolated background rendering into dedicated non-interactive layers behind ReactFlow (`z-0`) to avoid graph re-renders and aspect ratio stretching (`bg-cover bg-center`).
  - Instant zero-latency display via `localStorage` mirroring and global persistence across devices in SQLite server settings (`settings.topologyBg`, `settings.topologyBgDim`) via `/api/theme`.

# v0.5.346 (2026-10-31) · 9 commits

## Features & Improvements

- **Custom Theme Accent Color (Free Theme Color Customization)**:
  - Introduced arbitrary theme accent color customization via interactive native color picker and custom hex code input in `ThemeModal`.
  - Added curated palette presets (Coral, Blue, Emerald, Purple, Rose, Amber, Cyan, Indigo) with one-click reset to default 9Router coral.
  - Dynamically recalculates primary, hover, brand scale, aurora glow, focus ring, and text selection highlight tokens across both dark and glass backgrounds with instant live preview.
  - Persisted globally in server settings (`settings.themeColor`) via `/api/theme` and synced across sessions, with pre-paint bootstrap script preventing theme color flicker.
- **Restoration of AI Anti Slop Plugin**:
  - Restored full standalone Anti Slop natural AI plugin across runtime, dashboard, and API endpoints (`/api/plugins`, `/api/models`).
  - Added level selector in the Plugins dashboard supporting `lite`, `full`, and `ultra` intensities with real-time prompt rule injection and token estimation.
  - Re-registered `antiSlop` capacity mark in `CAPACITY_META` and `PLUGIN_MARK_META` for model capability badges.
- **Upstream Master Synchronization & Merge (v0.5.306 – v0.5.345)**:
  - **OpenCode Free Single Card & Dual Lane**: Consolidated direct and CLI lanes into one OpenCode Free provider card with a live hammer toggle (`Direct TLS` vs `With CLI`), TLS client routing, egress tunnel, and residential fallback.
  - **Gemini Web Cookie Session Restoration**: Reverse-engineered `gemini-web` provider supporting separated `__Secure-1PSID` and `__Secure-1PSIDTS` inputs, session auto-validation, proxy-aware requests, and terminal frame stream completion.
  - **Tool Calling Bridge Plugin**: Flattened client tools for text-only upstreams into prompt definitions and reconstructed standardized tool calls from model output.
  - **Local Ollama Extensions**: Built-in TTS engine supporting Phonon voices and normalized `/v1/embeddings` embedding adapter.
  - **Model Studio Bulk Edit & Duplication**: Batch update input/output token multipliers and context windows, with clone/duplicate buttons for custom models.
  - **Usage Command Center**: Mobile-responsive hourly heatmap, scaled daily token savings, and memoized metrics caching.
  - **Global Error Masking**: Comprehensive `Hide Raw Errors` coverage across all streaming SSE frames and non-JSON upstream errors.
  - **UI Design System Standardization**: Replaced all OS emoji with design tokens, Material Symbols, and `LocaleBadge` chips.
  - **Preserved Dayy4dev Custom Features**: Zero-config auto-routing dynamic scoring engine with session stickiness, background PRD Builder with notification bell tracking, model test store with latency badges, and collapsible sidebar toggle.

## Fixes

- **Custom Plugins 3-Column Responsive Grid**:
  - Expanded Custom Plugins card grid (`/dashboard/plugins`) from a constrained 2-column layout to a 3-column layout on large screens (`lg:grid-cols-3`).
  - Removed restrictive `max-w-4xl` container boundary so cards seamlessly occupy full dashboard width while maintaining 1-column on mobile and 2-column on tablet viewports.
  - Hardened card element responsiveness with `min-w-0` on headers, `shrink-0` on toggles, `flex-wrap` on model selection controls, and responsive truncation on model badges.
- **Theme-Aware Text Selection Highlight**:
  - Connected `::selection` background and text foreground across light and dark modes to `var(--color-primary-rgb)` and `var(--color-brand-200)` so highlighted text dynamically honors the chosen theme accent color instead of staying hardcoded coral.
- **Provider Topology Live Edge Colors**:
  - Connected `ProviderTopology` last-routed edge stroke and active electric particle beam (outer halo, plasma flow, energy orbs, and sparks) to `var(--color-primary)` so active streaming transfers dynamically honor custom theme accent colors while preserving intense white hot-core energy aesthetics.
  - Synced active router core pulse glow, badge color, and keyframes with `var(--color-primary)`.
  - Replaced static favicon on the central 9Router node with a theme-reactive SVG icon gradient using `--color-primary`.
  - Harmonized active provider target nodes with theme primary border glow, subtle background tint, and crisp white typography for clean visual circuit continuity.
- **API Keys Responsive Layout on Mobile & Small Screens**:
  - Cleaned up duplicate badge elements and uncontained creation date leftover from upstream merge conflict that caused element overlaps and wrapped rows on mobile.
  - Standardized usage and limit monitoring via `LimitBadge` with automatic quota exhaustion alerts and expiry countdown.
  - Restructured the actions toolbar to stretch full-width with a dedicated active state indicator on compact viewports.

# v0.5.305 (2026-10-25) · 2 commits

## Features & Improvements

- **Fix Active All Model Behavior**:
  - Resolved non-functioning "Active All" button on provider detail page: enabling all models now re-activates disabled models and imports all available catalog/suggested models into the active list simultaneously.
  - Added bulk import support (`{ models: [...] }`) to `/api/models/custom` POST endpoint to activate entire provider model catalogs in a single fast round-trip.
  - Separated disabled models from active models in the display grid so disabled states are clearly visible and restorable under the "Disabled models" section.
- **Upstream Master Synchronization & Merge**:
  - Merged upstream `master` (v0.5.305) into `dev` branch with all 7 merge conflicts resolved cleanly.
  - Retained Dayy4dev custom features: PRD Builder with background store persistence, Prompt Injection, zero-config in-memory auto-routing with session stickiness, and collapsible sidebar.
  - Synced WorkBuddy 5.8.4 channel verification headers (UUIDv7 + W3C/B3 trace family) for CodeBuddy International.
  - Integrated upstream OpenCode V2 engine, CLI runner, zero-output rescue, and reasoning token folding.

# v0.5.215 (2026-10-18) · 8 commits

## Features & Improvements

- **PRD Builder Background Generation & Persistence**: Moved PRD generation state and streaming lifecycle into global Zustand store (`usePrdStore`) so generating documents and extracting task lists continue seamlessly across page navigation without losing progress or streaming buffers.
- **PRD Generation Progress in Notification Bell**: Direct integration with `taskStore` displaying live drafting/reviewing progress, character counter, and cancel control in the notification bell menu.
- **Change Log Accent Branding**: Updated Dayy4dev tab styling to vibrant blue (`#3b82f6`) and differentiated Serenhope tab to emerald green (`#10b981`).
- **Global Model Test Store**: Persist model testing progress, latency, and status badges across page navigation and SPA route switching (`useModelTestStore`).
- **Live Model Testing Progress in Notification Bell**: Direct integration with `taskStore` showing dynamic percentage and real-time pass/fail counters.
- **Single Progress Bar per View**: Cleaned up duplicated progress bar rendering in provider detail pages.
- **SPA Bell Navigation Fix**: Prevent full browser page reload and task abortion when clicking running task notifications.
- **Prompt Injection & PRD Builder Protection**: Fully preserved and integrated custom tools across upstream merges.
- **Repository Tracker**: Update check system points to `Dayy4dev/9router` (`dev` branch).

# v0.5.214 (2026-10-18) · 2 commits

## Fixes

- **API Models Studio Target Guard**: Fixed ReferenceError on `pluginMarks` loop in studio models and guarded `onSelect` in Prompt Injection.
- **AutoRouter Provider Resolution**: Fixed relative import path for providers in autoRouter to resolve 500 errors.
