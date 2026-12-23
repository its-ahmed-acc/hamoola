#!/usr/bin/env node
// Imports gate: every relative import in the project resolves to a real file.
// Catches the classic "moved a file, forgot a path" and "imported a file that
// only exists on my machine". Exit 0 clean, 1 unresolved, 2 nothing to check.
import { readdirSync, statSync, readFileSync, existsSync } from "node:fs";
import { join, dirname, extname, resolve } from "node:path";

const SKIP = new Set(["node_modules", ".git", "dist", "build", "vendor", ".next", ".nuxt", "coverage", "__pycache__"]);
const EXT = new Set([".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".vue", ".svelte"]);
const RESOLVE = ["", ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".json",
  "/index.js", "/index.mjs", "/index.ts", "/index.tsx", "/index.jsx", "/index.vue"];
const IMPORT = /(?:import\s[^;'"]*?from\s*|import\s*|require\s*\(\s*|import\s*\(\s*)['"]([^'"]+)['"]/g;

const root = process.argv[2] || ".";
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    let info;
    try { info = statSync(full); } catch { continue; }
    if (info.isDirectory()) walk(full);
    else if (EXT.has(extname(name))) files.push(full);
  }
})(root);

const findings = [];
let checked = 0;
for (const file of files) {
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(IMPORT)) {
    const spec = match[1];
    if (!spec.startsWith(".") && !spec.startsWith("/")) continue; // package import
    checked += 1;
    const base = spec.startsWith("/") ? resolve(root, "." + spec) : resolve(dirname(file), spec);
    const hit = RESOLVE.some((suffix) => existsSync(base + suffix));
    if (!hit) {
      const line = text.slice(0, match.index).split("\n").length;
      findings.push(`${file}:${line}: unresolved-import: ${spec}`);
    }
  }
}
if (findings.length) {
  console.log(findings.join("\n"));
  console.log(`${findings.length} unresolved import(s) in ${files.length} files`);
  process.exit(1);
}
if (!files.length) {
  console.log("no js/ts files to check");
  process.exit(2);
}
console.log(`${checked} relative import(s) across ${files.length} files, all resolved`);
process.exit(0);
