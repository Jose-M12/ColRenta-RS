#!/usr/bin/env node
/**
 * Node subprocess bridge: reads canonical JSON from stdin, outputs TaxResult JSON.
 */
import { readFileSync } from "node:fs";
import { calculateDeclaration } from "../lib/calculate-service.mjs";
import { saveSession } from "../lib/db.mjs";
import { exportAll } from "../lib/export.mjs";

async function main() {
  const args = process.argv.slice(2);
  let input;

  if (args.includes("--file")) {
    const idx = args.indexOf("--file");
    const path = args[idx + 1];
    input = JSON.parse(readFileSync(path, "utf8"));
  } else if (args.includes("--demo")) {
    input = JSON.parse(
      readFileSync(new URL("../data/dummy.json", import.meta.url), "utf8"),
    );
  } else {
    const chunks = [];
    for (const chunk of process.stdin) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString("utf8").trim();
    if (!raw) {
      console.error("Usage: node calculate.mjs [--demo] [--file path] [--save] [--export]");
      process.exit(1);
    }
    input = JSON.parse(raw);
  }

  const output = await calculateDeclaration(input, {
    source: args.includes("--demo") ? "demo" : "cli",
  });

  if (args.includes("--save")) {
    const saved = await saveSession(output.canonical, output.result);
    output.sessionId = saved.id;
  }

  if (args.includes("--export")) {
    output.exports = await exportAll(output.canonical, output.result);
  }

  process.stdout.write(JSON.stringify(output, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});