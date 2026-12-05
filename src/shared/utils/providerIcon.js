// Provider icon paths under /public/providers.
// Alias related brands; session-cache 404s so one miss never spams again.

const ICON_ALIASES = {
  mimocode: "xiaomi-mimo",
  "gemini-web": "gemini",
  "deepseek-web": "deepseek",
  "opencode-zen": "opencode",
  "opencode-v2": "opencode",
  "perplexity-agent": "perplexity",
  "gitlab-duo": "gitlab",
  "vercel-ai-gateway": "vercel",
  "ollama-search": "ollama",
  // MiniMax Code rides the existing MiniMax brand mark
  "minimax-code": "minimax",
  "minimax-code-global": "minimax",
  zcode: "glm",
  freepi: "freepi.svg",
  fp: "freepi.svg",
  "free-pi": "freepi.svg",
  fpsearch: "freepi.svg",
  "freepi-search": "freepi.svg",
  "fp-search": "freepi.svg",
  // Web-cookie providers ship their own mark under the long name
  cg: "chatgpt-web",
  "chatgpt-web": "chatgpt-web",
  cw: "claude-web",
  "claude-web": "claude-web",
  cpw: "copilot-web",
  "copilot-web": "copilot-web",
  kweb: "kimi-web",
  "kimi-web": "kimi-web",
  zw: "zai-web",
  "zai-web": "zai-web",
  jetbrains: "jetbrains.svg",
  jb: "jetbrains.svg",
  junie: "jetbrains.svg",
};

const TYPE_PREFIX_ALIASES = {
  "openai-compatible-": "openai",
  "anthropic-compatible-": "anthropic",
  "custom-embedding-": "selfhosted-embedding",
};

// Runtime only - first 404 remembers id for the whole session
const failedIds = new Set();

function normalizeId(providerId) {
  if (!providerId || typeof providerId !== "string") return "";
  return providerId.trim().toLowerCase();
}

/** Resolve icon file id (after alias). Empty if previously failed this session. */
export function resolveProviderIconId(providerId) {
  const id = normalizeId(providerId);
  if (!id) return "";
  if (failedIds.has(id)) return "";
  let aliased = ICON_ALIASES[id] || id;
  for (const [prefix, target] of Object.entries(TYPE_PREFIX_ALIASES)) {
    if (aliased.startsWith(prefix)) {
      aliased = target;
      break;
    }
  }
  if (failedIds.has(aliased)) return "";
  return aliased;
}

/** `/providers/{id}.png` (or `.svg`) or null when previously failed. */
export function getProviderIconSrc(providerId) {
  const id = resolveProviderIconId(providerId);
  if (!id) return null;
  return id.endsWith(".svg") ? `/providers/${id}` : `/providers/${id}.png`;
}

/** Call from img onError so later mounts skip the request. */
export function markProviderIconMissing(providerId) {
  const id = normalizeId(providerId);
  if (id) failedIds.add(id);
  const aliased = ICON_ALIASES[id];
  if (aliased) failedIds.add(aliased);
}
