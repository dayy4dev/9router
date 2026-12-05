import { it, expect } from "vitest";

it("resolves every new web-cookie provider to an executor and imports cleanly", async () => {
  const { getExecutor } = await import("../../open-sse/executors/index.js");
  const names = {};
  for (const id of ["cg", "chatgpt-web", "kweb", "kimi-web", "cw", "claude-web", "cpw", "copilot-web", "zw", "zai-web"]) {
    const ex = getExecutor(id);
    names[id] = ex?.constructor?.name || "none";
  }
  process.stderr.write(JSON.stringify(names, null, 1) + "\n");
  expect(names.cg).toBe("ChatGptWebExecutor");
  expect(names.kweb).toBe("KimiWebExecutor");
  expect(names.cw).toBe("DefaultExecutor");
  expect(names.cpw).toBe("DefaultExecutor");
  expect(names.zw).toBe("DefaultExecutor");
}, 60000);

it("keeps the kimi executor importable with its local tool bridge", async () => {
  const mod = await import("../../open-sse/executors/kimi-web.js");
  expect(mod.KimiWebExecutor).toBeTruthy();
  const bridge = await import("../../open-sse/executors/deepseekWebToolBridge.js");
  expect(typeof bridge.buildToolSystemPrompt).toBe("function");
  expect(typeof bridge.parseToolCallReply).toBe("function");
});
