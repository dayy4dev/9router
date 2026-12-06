import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Shared classification for browser-backed executors: distinguishes a missing Playwright
// Chromium binary (`chromium.launch: Executable doesn't exist at ...`) from a transient
// upstream fault. This is a host/config problem, not something a retry loop can fix, so
// executors must NOT surface it as a plain retryable 5xx (which marks the account
// unavailable / trips the provider circuit breaker).
export function isMissingBrowserExecutable(message) {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("executable doesn't exist") ||
    lower.includes("executablenotfound") ||
    lower.includes("playwright install") ||
    (lower.includes("chromium") && lower.includes("download"))
  );
}

/**
 * Chromium that the Playwright browser cache already holds. A host without
 * Google Chrome installed still has one whenever any Playwright project ran
 * `install chromium`, and reusing it avoids the ~360 MB download.
 */
function playwrightBundledChromium() {
  const env = process.env;
  const roots = [
    env.LOCALAPPDATA ? join(env.LOCALAPPDATA, "ms-playwright") : null,
    env.HOME ? join(env.HOME, ".cache", "ms-playwright") : null,
    env.USERPROFILE ? join(env.USERPROFILE, "AppData", "Local", "ms-playwright") : null,
  ].filter(Boolean);
  const relPaths =
    process.platform === "win32"
      ? [join("chrome-win64", "chrome.exe"), join("chrome-win", "chrome.exe")]
      : process.platform === "darwin"
        ? [join("chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium")]
        : [join("chrome-linux", "chrome")];

  for (const root of roots) {
    let dirs;
    try {
      dirs = readdirSync(root);
    } catch {
      continue;
    }
    // Newest build first: chromium-1248 > chromium-1100.
    const builds = dirs
      .filter((d) => d.startsWith("chromium-"))
      .sort((a, b) => Number(b.split("-")[1] || 0) - Number(a.split("-")[1] || 0));
    for (const build of builds) {
      for (const rel of relPaths) {
        const candidate = join(root, build, rel);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

/**
 * System Chrome path, or null to let Playwright use its own Chromium.
 * Reusing an installed Chrome avoids the ~360 MB `playwright-core install chromium`.
 */
export function resolveSystemChromeExecutable() {
  const env = process.env;
  const candidates = [
    env.NINEROUTER_BROWSER_BIN,
    env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    ...(env.PROGRAMFILES ? [join(env.PROGRAMFILES, "Google", "Chrome", "Application", "chrome.exe")] : []),
    ...(env["PROGRAMFILES(X86)"] ? [join(env["PROGRAMFILES(X86)"], "Google", "Chrome", "Application", "chrome.exe")] : []),
    ...(env.LOCALAPPDATA ? [join(env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe")] : []),
  ];
  return (
    candidates.find((candidate) => Boolean(candidate?.trim() && existsSync(candidate.trim()))) ||
    playwrightBundledChromium()
  );
}

/**
 * Download Playwright's own Chromium when the host has no browser at all.
 *
 * A machine that never installed Chrome (or any Playwright project) has no
 * executable to reuse, so the capture flow asks for one instead of failing:
 * `playwright-core install chromium` writes into the same ms-playwright cache
 * `resolveSystemChromeExecutable` already scans. Returns the resolved path, or
 * throws with the reason so the dialog can show it.
 */
export async function ensureChromiumExecutable(onProgress = () => {}) {
  const cached = resolveSystemChromeExecutable();
  if (cached) return cached;

  const { spawn } = await import("node:child_process");
  const { getRuntimeDir } = await import("../services/lazyRuntime.js");
  const cli = join(getRuntimeDir(), "node_modules", "playwright-core", "cli.js");
  if (!existsSync(cli)) {
    throw new Error(
      "No browser found and the Playwright downloader is not installed yet — open the login dialog once more after it finishes installing"
    );
  }

  onProgress("Downloading Chromium (~120 MB, one time)");
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, "install", "chromium"], {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stderr = "";
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      reject(new Error("Chromium download timed out"));
    }, 10 * 60 * 1000);
    child.stderr?.on("data", (chunk) => { stderr += String(chunk); });
    child.on("error", (err) => { clearTimeout(timer); reject(new Error(`Chromium download failed: ${err.message}`)); });
    child.on("close", (status) => {
      clearTimeout(timer);
      if (status === 0) resolve();
      else reject(new Error(`Chromium download failed (${status}): ${stderr.slice(-200)}`));
    });
  });

  const downloaded = resolveSystemChromeExecutable();
  if (!downloaded) throw new Error("Chromium downloaded but no executable was found — set CHROME_PATH");
  return downloaded;
}

/**
 * Launch Chromium, falling back to Playwright's bundled build when the
 * configured system Chrome exists but cannot start (snap wrapper, stale build).
 */
export async function launchChromiumWithFallback(chromium, options = {}) {
  const executablePath = options.executablePath;
  if (!executablePath) return chromium.launch(options);
  try {
    return await chromium.launch(options);
  } catch (error) {
    console.warn(
      `[browser] ${executablePath} failed to launch (${error?.message || error}) — retrying with Playwright's Chromium`
    );
    const { executablePath: _ignored, ...rest } = options;
    return chromium.launch(rest);
  }
}

// A headed Chromium launched on a host with no X server (Docker image, bare VPS)
// dies at launch. Host/config problem like a missing binary — not a transient upstream fault.
export function isMissingDisplay(message) {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("xserver") ||
    lower.includes("x server") ||
    lower.includes("headed browser without") ||
    lower.includes("$display")
  );
}
