#!/usr/bin/env node
/**
 * Minimal OpenAI-compatible chat-completions server for the isolated Pi lab.
 *
 * It never calls a real model. The last user message selects a scripted
 * scenario, and the server answers with deterministic read/grep/find/ls tool
 * calls (or a final text response after the scripted tools have run).
 *
 * Usage:
 *   node scripts/mock-provider.mjs [--host 127.0.0.1] [--port 43123]
 *
 * Scenario selection in the Pi prompt:
 *   scenario: read-burst
 *   scenario: read-sequential
 *   scenario: search-scope
 *   scenario: limits
 *   scenario: grep-lines
 *   scenario: mixed
 *   scenario: error
 */

import http from "node:http";

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 43123;
const MODEL_ID = "mock-tool";
const MODEL_NAME = "Mock Tool";

function parseArgs(argv) {
  let host = process.env.PI_MOCK_HOST || DEFAULT_HOST;
  let port = Number(process.env.PI_MOCK_PORT || DEFAULT_PORT);
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--host" && argv[i + 1]) host = argv[++i];
    else if (argv[i] === "--port" && argv[i + 1]) port = Number(argv[++i]);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port: ${port}`);
  }
  return { host, port };
}

function textOf(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && typeof part.text === "string") return part.text;
        return "";
      })
      .join("");
  }
  return "";
}

function lastUserIndex(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.role === "user") return i;
  }
  return -1;
}

function selectedScenario(messages) {
  const index = lastUserIndex(messages);
  if (index < 0) return "read-sequential";
  const prompt = textOf(messages[index]?.content).trim();
  const match = /(?:scenario|mock)\s*[:=]\s*([a-z0-9_-]+)/i.exec(prompt);
  if (match?.[1]) return match[1].toLowerCase();
  // Bare scenario names are convenient when typing into a TUI by hand: a
  // colon needs Shift, and some terminal automation leaves Shift stuck.
  const bare = /^(read-burst|read-sequential|search-scope|limits|grep-lines|mixed|error|single-read)$/i.exec(prompt);
  return bare?.[1]?.toLowerCase() || "read-sequential";
}

function toolResultCount(messages) {
  const index = lastUserIndex(messages);
  if (index < 0) return 0;
  let count = 0;
  for (let i = index + 1; i < messages.length; i += 1) {
    if (messages[i]?.role === "tool") count += 1;
  }
  return count;
}

function readCall(path) {
  return { name: "read", arguments: { path } };
}

function grepCall(args) {
  return { name: "grep", arguments: args };
}

function findCall(args) {
  return { name: "find", arguments: args };
}

function lsCall(args) {
  return { name: "ls", arguments: args };
}

const READ_FILES = [
  "demo/alpha.txt",
  "demo/beta.txt",
  "demo/gamma.txt",
  "demo/delta.txt",
  "demo/epsilon.txt",
];

function scenarioCalls(scenario, step) {
  // Every non-sequential scenario returns its whole tool batch in the first
  // assistant turn, then a final text response once any tool result comes back.
  // Without this guard the mock would keep replaying the same tool forever.
  if (scenario !== "read-sequential" && step > 0) {
    return { calls: [], finalText: `mock: ${scenario} complete` };
  }

  switch (scenario) {
    case "read-burst":
      return {
        calls: READ_FILES.map(readCall),
        finalText: "mock: read-burst complete",
      };
    case "read-sequential":
      if (step < READ_FILES.length) {
        return { calls: [readCall(READ_FILES[step])], finalText: null };
      }
      return { calls: [], finalText: "mock: read-sequential complete" };
    case "search-scope":
      return {
        calls: [
          grepCall({ pattern: "marker", path: "demo/sub" }),
          findCall({ pattern: "*.txt", path: "demo/sub" }),
          lsCall({ path: "demo/sub" }),
        ],
        finalText: "mock: search-scope complete",
      };
    case "limits":
      return {
        calls: [
          grepCall({ pattern: "target-line", path: "demo/limit", limit: 2 }),
          findCall({ pattern: "*.txt", path: "demo", limit: 2 }),
          lsCall({ path: "demo", limit: 2 }),
        ],
        finalText: "mock: limits complete",
      };
    case "grep-lines":
      return {
        calls: [grepCall({ pattern: "longline", path: "demo", limit: 10 })],
        finalText: "mock: grep-lines complete",
      };
    case "mixed":
      return {
        calls: [
          readCall("demo/alpha.txt"),
          grepCall({ pattern: "marker", path: "demo/sub" }),
          findCall({ pattern: "*.txt", path: "demo/sub" }),
          lsCall({ path: "demo/sub" }),
        ],
        finalText: "mock: mixed complete",
      };
    case "error":
      return {
        calls: [readCall("demo/missing.txt")],
        finalText: "mock: error complete",
      };
    case "single-read":
      return { calls: [readCall("demo/alpha.txt")], finalText: "mock: single-read complete" };
    default:
      return {
        calls: [readCall("demo/alpha.txt")],
        finalText: `mock: unknown scenario "${scenario}"`,
      };
  }
}

function usage(promptTokens = 12, completionTokens = 8) {
  return {
    prompt_tokens: promptTokens,
    completion_tokens: completionTokens,
    total_tokens: promptTokens + completionTokens,
  };
}

function chunkBase(model) {
  return {
    id: `chatcmpl-mock-${Date.now()}`,
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1000),
    model,
  };
}

function sseChunk(res, payload) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function sendSse(res, model, calls, finalText) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders?.();

  const base = chunkBase(model);
  sseChunk(res, {
    ...base,
    choices: [{ index: 0, delta: { role: "assistant" }, finish_reason: null }],
  });

  if (calls.length > 0) {
    calls.forEach((call, index) => {
      sseChunk(res, {
        ...base,
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [
                {
                  index,
                  id: `call_mock_${Date.now()}_${index}`,
                  type: "function",
                  function: {
                    name: call.name,
                    arguments: JSON.stringify(call.arguments),
                  },
                },
              ],
            },
            finish_reason: null,
          },
        ],
      });
    });
    sseChunk(res, {
      ...base,
      choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }],
    });
  } else {
    sseChunk(res, {
      ...base,
      choices: [
        {
          index: 0,
          delta: { content: finalText || "mock: complete" },
          finish_reason: null,
        },
      ],
    });
    sseChunk(res, {
      ...base,
      choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
    });
  }

  sseChunk(res, {
    ...base,
    choices: [],
    usage: usage(),
  });
  res.write("data: [DONE]\n\n");
  res.end();
}

function sendJson(res, model, calls, finalText) {
  const message = {
    role: "assistant",
    content: calls.length > 0 ? null : finalText || "mock: complete",
  };
  if (calls.length > 0) {
    message.tool_calls = calls.map((call, index) => ({
      id: `call_mock_${Date.now()}_${index}`,
      type: "function",
      function: {
        name: call.name,
        arguments: JSON.stringify(call.arguments),
      },
    }));
  }
  const body = JSON.stringify({
    id: `chatcmpl-mock-${Date.now()}`,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message,
        finish_reason: calls.length > 0 ? "tool_calls" : "stop",
      },
    ],
    usage: usage(),
  });
  res.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

const { host, port } = parseArgs(process.argv.slice(2));

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || `${host}:${port}`}`);

    if (req.method === "GET" && url.pathname === "/health") {
      const body = JSON.stringify({ ok: true, model: MODEL_ID });
      res.writeHead(200, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
      res.end(body);
      return;
    }

    if (req.method === "GET" && url.pathname === "/v1/models") {
      const body = JSON.stringify({
        object: "list",
        data: [{ id: MODEL_ID, object: "model", created: Math.floor(Date.now() / 1000), owned_by: "pi-lab" }],
      });
      res.writeHead(200, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
      res.end(body);
      return;
    }

    if (req.method === "POST" && url.pathname === "/v1/chat/completions") {
      const body = await readBody(req);
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const scenario = selectedScenario(messages);
      const step = toolResultCount(messages);
      const script = scenarioCalls(scenario, step);
      const model = typeof body.model === "string" && body.model.length > 0 ? body.model : MODEL_ID;

      console.log(
        `[mock] scenario=${scenario} step=${step} tools=${script.calls.map((call) => call.name).join(",") || "final"} stream=${body.stream !== false}`,
      );

      if (body.stream === false) {
        sendJson(res, model, script.calls, script.finalText);
      } else {
        sendSse(res, model, script.calls, script.finalText);
      }
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("not found\n");
  } catch (error) {
    console.error("[mock] request failed:", error);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    }
    res.end(`mock provider error: ${error instanceof Error ? error.message : String(error)}\n`);
  }
});

server.listen(port, host, () => {
  console.log(`[mock] OpenAI-compatible endpoint: http://${host}:${port}/v1`);
  console.log(`[mock] model: ${MODEL_NAME} (${MODEL_ID})`);
});
