/* helpers.mjs - loads the browser modules in the Node realm so the same code
 * that runs on the phone is what the tests exercise. `new Function` keeps the
 * realm identical (a vm context gives arrays a different prototype, which a
 * library like ExcelJS then refuses to treat as arrays). */
import { readFileSync } from "node:fs";

export function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    clear: () => map.clear(),
    dump: () => Object.fromEntries(map)
  };
}

export function loadApp(files = ["format.js", "store.js", "legacy.js"]) {
  const window = {};
  const storage = memoryStorage();
  window.localStorage = storage;
  window.window = window;
  for (const file of files) {
    const path = new URL(`../src/js/${file}`, import.meta.url);
    const source = readFileSync(path, "utf8");
    const run = new Function("window", "localStorage", "console", "TextEncoder", `${source}\n//# sourceURL=${file}`);
    run(window, storage, console, TextEncoder);
  }
  return { H: window.H, storage };
}

export function tokensPalette() {
  const css = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
  const values = {};
  for (const match of css.matchAll(/(--[a-z-]+):\s*([^;]+);/g)) {
    values[match[1]] = match[2].trim();
  }
  return values;
}
