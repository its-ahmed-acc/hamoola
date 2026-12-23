/* browser-check.mjs - drives the real app in Chrome at phone widths and checks
 * what a screenshot cannot: no sideways scroll, nothing clipped, every tap
 * target at least 44px, no console errors. Writes renders when asked.
 *
 *   node tools/browser-check.mjs                 check every screen at 375 and 320
 *   node tools/browser-check.mjs --out /downloads/renders
 *
 * A screen that fails prints the offending selector and exits 1. */
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "..");
const SRC = join(ROOT, "src");
const OUT_ARG = process.argv.indexOf("--out");
const OUT = OUT_ARG > -1 ? process.argv[OUT_ARG + 1] : null;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/* ------------------------------------------------------------- fixtures */

function iso(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function fixture() {
  const types = [
    { id: "typ_sand", name: "تربة ورمال", createdAt: iso(40) },
    { id: "typ_stone", name: "سن ومواد تكسير", createdAt: iso(40) },
    { id: "typ_gravel", name: "زلط مغسول", createdAt: iso(40) },
    { id: "typ_long", name: "مواد تكسير ومحاجر ومنقولات ثقيلة للردم", createdAt: iso(40) }
  ];
  const vehicles = [
    { id: "veh_1", plate: "أ ب ج 1234", capacity: 20000, trailerNo: "ط ر 5678", trailerCapacity: 8000, status: "active", supplyTypeIds: ["typ_sand", "typ_stone"], notes: "", createdAt: iso(30) },
    { id: "veh_2", plate: "س ص ع 9087", capacity: 18000, trailerNo: "", trailerCapacity: 0, status: "active", supplyTypeIds: [], notes: "", createdAt: iso(30) },
    { id: "veh_3", plate: "١٢٣٤ أ ب", capacity: 12500, trailerNo: "ن ن 4433", trailerCapacity: 0, status: "stopped", supplyTypeIds: ["typ_gravel"], notes: "موقوفة للصيانة", createdAt: iso(25) },
    { id: "veh_4", plate: "ق ر 8877 مقطورة كبيرة", capacity: 24000, trailerNo: "ط ط 9911", trailerCapacity: 12000, status: "active", supplyTypeIds: [], notes: "", createdAt: iso(20) },
    { id: "veh_5", plate: "د ه و 5566", capacity: 16500, trailerNo: "", trailerCapacity: 0, status: "active", supplyTypeIds: [], notes: "", createdAt: iso(10) },
    { id: "veh_6", plate: "ز ح ط 3344", capacity: 20000, trailerNo: "ي ك 1122", trailerCapacity: 9000, status: "active", supplyTypeIds: [], notes: "", createdAt: iso(5) }
  ];
  const loads = [];
  const qtys = [12500, 20000, 18000, 9500, 24000, 12500, 16500, 8000, 333, 1000];
  for (let i = 0; i < 42; i += 1) {
    const vehicle = vehicles[i % vehicles.length];
    loads.push({
      id: "lod_" + i,
      date: iso(Math.floor(i / 3)),
      vehicleId: vehicle.id,
      supplyTypeId: types[i % types.length].id,
      qty: qtys[i % qtys.length],
      notes: i % 7 === 0 ? "ملاحظة على التكعيبة دي للاختبار" : "",
      createdAt: iso(Math.floor(i / 3)) + "T08:00:00.000Z"
    });
  }
  return { version: 2, vehicles, supplyTypes: types, loads, meta: { createdAt: iso(40) } };
}

function emptyFixture() {
  return { version: 2, vehicles: [], supplyTypes: [], loads: [], meta: { createdAt: iso(1) } };
}

/* ------------------------------------------------------------- server */

function serve() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    let path = join(SRC, decodeURIComponent(url.pathname));
    if (url.pathname === "/") path = join(SRC, "index.html");
    if (url.pathname === "/favicon.ico") {
      res.writeHead(204);
      res.end();
      return;
    }
    try {
      const body = await readFile(path);
      res.writeHead(200, { "content-type": MIME[extname(path)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end("not found");
    }
  });
  return new Promise((done) => {
    server.listen(0, "127.0.0.1", () => done({ server, port: server.address().port }));
  });
}

/* ------------------------------------------------------------- checks */

const SCREENS = [
  { name: "home", run: "H.app.go('home')" },
  { name: "loads", run: "H.app.go('loads')" },
  { name: "vehicles", run: "H.app.go('vehicles')" },
  { name: "vehicle", run: "H.app.openVehicle('veh_1')" },
  { name: "reports", run: "H.app.go('reports')" },
  { name: "reports-bottom", run: "H.app.go('reports'); var b=document.querySelector('[data-testid=\"reports-export\"]'); if (b) b.scrollIntoView({ block: 'center' });" },
  { name: "types", run: "H.app.openTypes()" },
  { name: "data", run: "H.app.go('data')" },
  { name: "form-load", run: "H.app.go('loads'); H.screens.openLoadForm(null, H.app.ctx())" },
  { name: "form-vehicle", run: "H.app.go('vehicles'); H.screens.openVehicleForm(null, H.app.ctx())" }
];

const AUDIT = () => {
  const problems = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > window.innerWidth + 1) {
    problems.push(`page scrolls sideways: ${doc.scrollWidth} > ${window.innerWidth}`);
  }
  const scrollable = (node) => {
    const style = getComputedStyle(node);
    return style.overflowX === "auto" || style.overflowX === "scroll";
  };
  document.querySelectorAll("body *").forEach((node) => {
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    if (node.scrollWidth > node.clientWidth + 1 && !scrollable(node)) {
      const text = (node.textContent || "").trim().slice(0, 40);
      problems.push(`clipped: <${node.tagName.toLowerCase()} class="${node.className}"> ${node.scrollWidth}>${node.clientWidth} "${text}"`);
    }
    if (rect.right > window.innerWidth + 1 && !scrollable(node.parentElement || document.body)) {
      const text = (node.textContent || "").trim().slice(0, 30);
      problems.push(`past the edge: <${node.tagName.toLowerCase()} class="${node.className}"> right=${Math.round(rect.right)} "${text}"`);
    }
  });
  const exportBtn = document.querySelector('[data-testid="reports-export"]');
  if (exportBtn) {
    const rect = exportBtn.getBoundingClientRect();
    if (rect.height < 43.5) {
      problems.push(`export button squashed: ${rect.height.toFixed(1)}px`);
    }
    // Below the fold is fine when the screen scrolls; clipped is not.
    const view = document.getElementById("view");
    const scrolls = view && view.scrollHeight > view.clientHeight + 1;
    if (rect.bottom > window.innerHeight + 1 && !scrolls) {
      problems.push(`export button clipped and the screen does not scroll: bottom=${Math.round(rect.bottom)} of ${window.innerHeight}`);
    }
  }
  document.querySelectorAll(".chip").forEach((chip) => {
    const rect = chip.getBoundingClientRect();
    const parent = chip.parentElement.getBoundingClientRect();
    if (rect.left < parent.left - 1 || rect.right > parent.right + 1) {
      problems.push(`chip cut by its row: "${chip.textContent.trim()}"`);
    }
  });
  const backBtn = document.getElementById("backBtn");
  const stacked = window.H && window.H.app ? window.H.app.route().stack.length > 0 : false;
  if (backBtn && backBtn.offsetParent !== null && !stacked) {
    problems.push("back button is visible on a screen with an empty stack");
  }
  if (backBtn && backBtn.offsetParent === null && stacked) {
    problems.push("back button is hidden on a stacked screen");
  }
  document.querySelectorAll("button, select, input, textarea, a[href]").forEach((node) => {
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    // Sub-pixel layout rounds 44px down to 43.x; a real target is never < 43.5.
    if (rect.height < 43.5) {
      const text = (node.textContent || node.getAttribute("aria-label") || "").trim().slice(0, 24);
      problems.push(`tap target ${rect.height.toFixed(1)}px tall: <${node.tagName.toLowerCase()} class="${node.className}"> "${text}"`);
    }
  });
  return problems;
};

async function main() {
  const executablePath = chromePath();
  if (!executablePath) {
    console.log("SKIP no chrome binary found");
    process.exit(2);
  }
  const { server, port } = await serve();
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none", "--lang=ar"]
  });
  if (OUT) await mkdir(OUT, { recursive: true });

  const data = fixture();
  const sizes = [
    { label: "375", width: 375, height: 812 },
    { label: "320", width: 320, height: 640 }
  ];
  const failures = [];
  const page = await browser.newPage();
  // Reduced motion makes screenshots stable and proves the media query works.
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);

  for (const size of sizes) {
    await page.setViewport({ width: size.width, height: size.height, deviceScaleFactor: 2 });
    for (const screen of SCREENS) {
      const errors = [];
      page.removeAllListeners("console");
      page.removeAllListeners("pageerror");
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.evaluateOnNewDocument((payload) => {
        window.__FIXTURES = payload;
      }, { data, empty: emptyFixture() });
      await page.goto(`http://127.0.0.1:${port}/index.html?fixture=data`, { waitUntil: "load" });
      await page.evaluate(screen.run);
      await new Promise((done) => setTimeout(done, 60));
      const problems = await page.evaluate(AUDIT);
      errors.forEach((text) => problems.push("console: " + text));
      if (problems.length) {
        failures.push({ size: size.label, screen: screen.name, problems });
      }
      if (OUT) {
        await page.screenshot({ path: join(OUT, `${screen.name}-${size.label}.png`), fullPage: false });
      }
    }
  }

  // The empty state must render too, and must not break the layout.
  await page.setViewport({ width: 320, height: 640, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument((payload) => {
    window.__FIXTURES = payload;
  }, { data, empty: emptyFixture() });
  for (const screen of [SCREENS[0], SCREENS[1], SCREENS[2]]) {
    await page.goto(`http://127.0.0.1:${port}/index.html?fixture=empty`, { waitUntil: "load" });
    await page.evaluate(screen.run);
    const problems = await page.evaluate(AUDIT);
    if (problems.length) failures.push({ size: "320", screen: screen.name + "-empty", problems });
    if (OUT) await page.screenshot({ path: join(OUT, `${screen.name}-empty-320.png`), fullPage: false });
  }

  await browser.close();
  server.close();

  if (failures.length) {
    failures.forEach((failure) => {
      console.log(`FAIL ${failure.screen} @ ${failure.size}`);
      failure.problems.slice(0, 12).forEach((problem) => console.log("       " + problem));
    });
    console.log(`${failures.length} screen(s) failed the layout check`);
    process.exit(1);
  }
  console.log(`${SCREENS.length} screens x 2 widths + 3 empty states: no overflow, nothing clipped, all tap targets 44px`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
