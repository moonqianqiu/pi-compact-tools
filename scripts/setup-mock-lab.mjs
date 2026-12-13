#!/usr/bin/env node
/**
 * Prepare the isolated Pi lab for the deterministic mock provider.
 *
 * Writes demo fixtures, `.pi-lab/agent/models.json`, and selects the mock model
 * as the lab default. Everything stays inside the git-ignored `.pi-lab`.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lab = path.join(root, ".pi-lab");
const agent = path.join(lab, "agent");
const demo = path.join(lab, "demo");
const port = Number(process.env.PI_MOCK_PORT || 43123);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid PI_MOCK_PORT: ${process.env.PI_MOCK_PORT}`);
}

function writeFile(relativePath, content) {
  const target = path.join(demo, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, "utf8");
}

fs.mkdirSync(agent, { recursive: true });

writeFile("alpha.txt", "alpha line 1\nalpha line 2\nalpha line 3\nalpha line 4\n");
writeFile("beta.txt", "beta line 1\nbeta line 2\n");
writeFile("gamma.txt", "gamma line 1\ngamma line 2\ngamma line 3\ngamma line 4\ngamma line 5\n");
writeFile("delta.txt", "delta line 1\ndelta line 2\ndelta line 3\n");
writeFile("epsilon.txt", "epsilon line 1\n");
writeFile("sub/needle.txt", "sub marker one\nsub marker two\nsub marker three\n");
writeFile("sub/nested/deep.txt", "deep line 1\ndeep line 2\n");
writeFile("longline.txt", `longline ${"x".repeat(4000)}\n`);
for (const name of ["one", "two", "three", "four", "five"]) {
  writeFile(`limit/${name}.txt`, `target-line in ${name}\ntarget-line again in ${name}\n`);
}

const models = {
  $schema: "https://pi.dev/schemas/models.schema.json",
  providers: {
    mock: {
      name: "Pi Lab Mock",
      baseUrl: `http://127.0.0.1:${port}/v1`,
      api: "openai-completions",
      apiKey: "mock",
      models: [
        {
          id: "mock-tool",
          name: "Mock Tool",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 128000,
          maxTokens: 8192,
        },
      ],
    },
  },
};
fs.writeFileSync(path.join(agent, "models.json"), `${JSON.stringify(models, null, 2)}\n`, "utf8");

const settingsPath = path.join(agent, "settings.json");
let settings = {};
if (fs.existsSync(settingsPath)) {
  const raw = fs.readFileSync(settingsPath, "utf8").trim();
  if (raw) settings = JSON.parse(raw);
}
settings.defaultProvider = "mock";
settings.defaultModel = "mock-tool";
const extraTools = ["+grep", "+find", "+ls"];
const currentTools = Array.isArray(settings.defaultTools) ? settings.defaultTools : [];
for (const tool of extraTools) {
  if (!currentTools.includes(tool)) currentTools.push(tool);
}
settings.defaultTools = currentTools;
fs.writeFileSync(settingsPath, `${JSON.stringify(settings, null, 2)}\n`, "utf8");

console.log(`mock lab ready: ${lab}`);
console.log("start it with:");
console.log(`  powershell -ExecutionPolicy Bypass -File "${path.join(root, "scripts", "run-mock-lab.ps1")}"`);
