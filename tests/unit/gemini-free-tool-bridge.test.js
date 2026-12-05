import { describe, it, expect, vi, afterEach } from "vitest";
import { GeminiFreeExecutor } from "../../open-sse/executors/gemini-free.js";
import { buildToolInstructions, buildToolReminder, TOOL_MARKERS } from "../../open-sse/executors/webCookieToolBridge.js";

// The relay answers plain text only. Tool calls therefore ride the prompt: the
// schema and a trailing reminder go out, and the fence in the reply is parsed
// back into standard OpenAI tool_calls.

const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_weather",
      description: "Current weather for a city",
      parameters: { type: "object", properties: { city: { type: "string" } }, required: ["city"] },
    },
  },
];

function sseResponse(chunks) {
  const body = chunks.map((t) => `data: ${JSON.stringify({ type: "chunk", text: t })}\n\n`).join("") +
    `data: ${JSON.stringify({ type: "done" })}\n\n`;
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

function captureFetch(chunks) {
  const calls = [];
  vi.stubGlobal("fetch", async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return sseResponse(chunks);
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("Gemini Free tool bridge", () => {
  it("encodes the schema and the trailing reminder instead of dropping tools", async () => {
    const calls = captureFetch(["hello"]);
    const executor = new GeminiFreeExecutor();
    await executor.execute({
      model: "gemini-3.1-flash-lite",
      body: { model: "gemini-3.1-flash-lite", messages: [{ role: "user", content: "weather in Jakarta?" }], tools: TOOLS },
      stream: false,
    });

    const sent = calls[0].body;
    expect(sent.systemInstruction).toContain("You have access to tools");
    expect(sent.systemInstruction).toContain("get_weather");
    const lastUser = sent.messages[sent.messages.length - 1];
    expect(lastUser.content).toContain("highest priority");
  });

  it("parses a marker fence back into tool_calls", async () => {
    captureFetch([
      `${TOOL_MARKERS.call} {"name": "get_weather", "arguments": {"city": "Jakarta"}} ${TOOL_MARKERS.call}`,
    ]);
    const executor = new GeminiFreeExecutor();
    const { response } = await executor.execute({
      model: "gemini-3.1-flash-lite",
      body: { model: "gemini-3.1-flash-lite", messages: [{ role: "user", content: "weather in Jakarta?" }], tools: TOOLS },
      stream: false,
    });

    const payload = await response.json();
    const choice = payload.choices[0];
    expect(choice.finish_reason).toBe("tool_calls");
    expect(choice.message.tool_calls).toHaveLength(1);
    expect(choice.message.tool_calls[0].function.name).toBe("get_weather");
    expect(JSON.parse(choice.message.tool_calls[0].function.arguments)).toEqual({ city: "Jakarta" });
  });

  it("streams tool_calls deltas when the reply carries a fence", async () => {
    captureFetch([
      `\`\`\`tool_call\n{"name": "get_weather", "arguments": {"city": "Bandung"}}\n\`\`\``,
    ]);
    const executor = new GeminiFreeExecutor();
    const { response } = await executor.execute({
      model: "gemini-3.1-flash-lite",
      body: { model: "gemini-3.1-flash-lite", messages: [{ role: "user", content: "weather?" }], tools: TOOLS },
      stream: true,
    });

    const raw = await response.text();
    expect(raw).toContain("\"tool_calls\"");
    expect(raw).toContain("get_weather");
    expect(raw).toContain("\"finish_reason\":\"tool_calls\"");
  });

  it("leaves a plain prose answer alone when no tool is called", async () => {
    captureFetch(["It is 31C and humid in Jakarta."]);
    const executor = new GeminiFreeExecutor();
    const { response } = await executor.execute({
      model: "gemini-3.1-flash-lite",
      body: { model: "gemini-3.1-flash-lite", messages: [{ role: "user", content: "weather?" }], tools: TOOLS },
      stream: false,
    });

    const payload = await response.json();
    expect(payload.choices[0].finish_reason).toBe("stop");
    expect(payload.choices[0].message.content).toBe("It is 31C and humid in Jakarta.");
    expect(payload.choices[0].message.tool_calls).toBeUndefined();
  });

  it("keeps the bridge prompt builders and the executor in the same fence style", () => {
    expect(buildToolInstructions({ tools: TOOLS }, "marker")).toContain(TOOL_MARKERS.call);
    expect(buildToolReminder("marker")).toContain("code block is NOT executed");
  });
});
