#!/usr/bin/env node
/**
 * Patch colombia-tax-engine ESM imports to include .js extensions (Node ESM requirement).
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const engineDist = join(__dirname, "../node_modules/colombia-tax-engine/dist");

function patchFile(filePath) {
  let content = readFileSync(filePath, "utf8");
  const patched = content
    .replace(/from '(\.\.?\/[^']+)'/g, (match, path) =>
      path.endsWith(".js") ? match : `from '${path}.js'`,
    )
    .replace(/export \* from '(\.\.?\/[^']+)'/g, (match, path) =>
      path.endsWith(".js") ? match : `export * from '${path}.js'`,
    )
    .replace(/export \{([^}]+)\} from '(\.\.?\/[^']+)'/g, (match, exports, path) =>
      path.endsWith(".js") ? match : `export {${exports}} from '${path}.js'`,
    );

  if (patched !== content) {
    writeFileSync(filePath, patched);
    console.log(`Patched: ${filePath}`);
  }
}

function walk(dir) {
  if (!existsSync(dir)) {
    console.warn("colombia-tax-engine dist not found, skipping patch");
    return;
  }
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".js")) patchFile(full);
  }
}

walk(engineDist);
console.log("Engine patch complete.");