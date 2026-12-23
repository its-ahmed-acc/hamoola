/* flow-check.mjs - clicks the add flows the way a person does and proves each
 * one persists. This exists because a user reported "adding does not work":
 * a unit test can be green while the button he taps leads nowhere.
 *
 *   node tools/flow-check.mjs [--src dir] [--shots dir]
 */
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "..");
const argOf = (name, fallback) => {
  const at = process.argv.indexOf(name);
  return at > -1 ? process.argv[at + 1] : fallback;
};
const SRC = resolve(argOf("--src", join(ROOT, "src")));
const SHOTS = argOf("--shots", null);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png"
};

function chromePath() {
  for (const candidate of [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"]) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return null;
}

function serve() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/favicon.ico") { res.writeHead(204); res.end(); return; }
    const path = url.pathname === "/" ? join(SRC, "index.html") : join(SRC, decodeURIComponent(url.pathname));
    try {
      const body = await readFile(path);
      res.writeHead(200, { "content-type": MIME[extname(path)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end("not found");
    }
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done({ server, port: server.address().port })));
}

const failures = [];
function check(name, condition, detail) {
  if (condition) { console.log(`  ok    ${name}`); return; }
  failures.push(`${name}${detail ? ": " + detail : ""}`);
  console.log(`  FAIL  ${name}${detail ? ": " + detail : ""}`);
}

async function main() {
  const executablePath = chromePath();
  if (!executablePath) { console.log("SKIP no chrome binary found"); process.exit(2); }
  const { server, port } = await serve();
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--lang=ar"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2 });
  const url = `http://127.0.0.1:${port}/index.html`;
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });

  const click = async (selector) => {
    await page.waitForSelector(selector, { visible: true, timeout: 4000 });
    await page.click(selector);
  };
  const clickText = async (selector, text) => {
    const handle = await page.evaluateHandle((sel, wanted) => {
      return [...document.querySelectorAll(sel)].find((node) => node.textContent.trim().includes(wanted)) || null;
    }, selector, text);
    const element = handle.asElement();
    if (!element) throw new Error(`no ${selector} with text "${text}"`);
    await element.click();
  };
  const text = (selector) => page.$eval(selector, (node) => node.textContent.trim());
  const exists = (selector) => page.$(selector).then(Boolean);

  // A clean install: no stored state at all.
  await page.goto(url, { waitUntil: "load" });
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  /* ------------------------------------- 0. the home add buttons */
  console.log("home add buttons, with a vehicle but no loads (his screen)");
  await page.evaluate(() => {
    window.H.store.addSupplyType("تربة ورمال");
    window.H.store.addVehicle({ plate: "أ ب ج 1234", capacity: "20" });
    window.H.app.render();
  });
  check("the big add button exists", await exists('[data-testid="home-add-load"]'));

  const openFormFrom = async (selector) => {
    const button = await page.$(selector);
    const box = await button.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await new Promise((done) => setTimeout(done, 250));
    return page.evaluate(() => {
      const field = document.querySelector('[data-testid="load-vehicle"]');
      if (!field) { return { open: false }; }
      const rect = field.getBoundingClientRect();
      return { open: true, visible: rect.top >= 0 && rect.bottom <= window.innerHeight, title: document.getElementById("appTitle").textContent };
    });
  };

  const big = await openFormFrom('[data-testid="home-add-load"]');
  check("the big button opens the load form on top", big.open === true, JSON.stringify(big));
  check("the form is on screen, not pushed off", big.visible === true, JSON.stringify(big));
  check("home is still behind the form", big.title === "حمولة", big.title);
  if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, "flow-home-add-375.png") }); }
  await page.evaluate(() => window.H.ui.closeSheet());

  const emptyAdd = await page.evaluateHandle(() => {
    const buttons = [...document.querySelectorAll('[data-testid="screen-home"] button')];
    return buttons.filter((node) => node.textContent.trim() === "تسجيل تكعيبة")[1] || null;
  });
  const emptyEl = emptyAdd.asElement();
  check("the empty-state add button is there too", Boolean(emptyEl));
  if (emptyEl) {
    const box = await emptyEl.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await new Promise((done) => setTimeout(done, 250));
    check("the empty-state button opens the same form", await exists('[data-testid="load-vehicle"]'));
    await page.evaluate(() => window.H.ui.closeSheet());
  }

  await click('[data-tab="loads"]');
  await click('[aria-label="تسجيل تكعيبة"]');
  check("the appbar button on التكعيبات opens the form", await exists('[data-testid="load-vehicle"]'));
  await page.evaluate(() => window.H.ui.closeSheet());

  /* ---------------------------------------------------- 1. supply type */
  console.log("supply type, from the البيانات tab");
  await click('[data-tab="data"]');
  check("the البيانات screen is showing", await exists('[data-testid="screen-data"]'));
  await clickText(".row", "أنواع التوريد");
  check("أنواع التوريد opens the types screen", await exists('[data-testid="screen-types"]'),
    "the row did not reach the types screen");
  check("the appbar says أنواع التوريد", (await text("#appTitle")) === "أنواع التوريد", await text("#appTitle"));
  if (await exists('[data-testid="add-type"]')) {
    await click('[data-testid="add-type"]');
  } else {
    await clickText('[data-testid="screen-types"] button', "إضافة نوع");
  }
  check("the add-type form opens", await exists('[data-testid="type-name"]'));
  await page.type('[data-testid="type-name"]', "ردم ودفان");
  await click('[data-testid="type-save"]');
  await new Promise((done) => setTimeout(done, 120));
  check("the new type is listed", (await page.$$eval(".row-title", (nodes) => nodes.map((n) => n.textContent))).includes("ردم ودفان"));
  if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, "flow-types-375.png") }); }

  await page.reload({ waitUntil: "load" });
  await click('[data-tab="data"]');
  await clickText(".row", "أنواع التوريد");
  check("the type survives an app restart",
    (await page.$$eval(".row-title", (nodes) => nodes.map((n) => n.textContent))).includes("ردم ودفان"));

  /* ---------------------------------------------------- 2. vehicle */
  console.log("vehicle");
  await click('[data-tab="vehicles"]');
  await click('[aria-label="إضافة عربية"]');
  check("the vehicle form opens", await exists('[data-testid="vehicle-plate"]'));
  await page.type('[data-testid="vehicle-plate"]', "أ ب ج 1234");
  await page.type('[data-testid="vehicle-capacity"]', "20");
  await click('[data-testid="vehicle-save"]');
  await new Promise((done) => setTimeout(done, 120));
  check("the vehicle is listed", (await page.$$eval(".row-title", (nodes) => nodes.map((n) => n.textContent))).includes("أ ب ج 1234"));
  await page.reload({ waitUntil: "load" });
  await click('[data-tab="vehicles"]');
  check("the vehicle survives an app restart",
    (await page.$$eval(".row-title", (nodes) => nodes.map((n) => n.textContent))).includes("أ ب ج 1234"));

  /* ---------------------------------------------------- 3. load */
  console.log("load, and the picker reading the type list");
  await click('[data-tab="loads"]');
  await click('[aria-label="تسجيل تكعيبة"]');
  check("the load form opens", await exists('[data-testid="load-vehicle"]'));
  const options = await page.$$eval('[data-testid="load-type"] option', (nodes) => nodes.map((n) => n.textContent));
  check("the load picker sees the new type", options.includes("ردم ودفان"), options.join(" | "));
  await page.select('[data-testid="load-vehicle"]', await page.$eval('[data-testid="load-vehicle"] option:nth-child(2)', (n) => n.value));
  await page.select('[data-testid="load-type"]', await page.$$eval('[data-testid="load-type"] option', (nodes) => nodes[nodes.length - 1].value));
  await page.type('[data-testid="load-qty"]', "12.5");
  await click('[data-testid="load-save"]');
  await new Promise((done) => setTimeout(done, 120));
  check("the load is listed with its plate", (await page.$$eval('[data-testid="load-row"] .row-title', (nodes) => nodes.map((n) => n.textContent))).includes("أ ب ج 1234"));
  check("the load shows the quantity", (await text('[data-testid="load-row"] .qty')).startsWith("12.5"));
  if (SHOTS) { await page.screenshot({ path: join(SHOTS, "flow-loads-375.png") }); }

  await page.reload({ waitUntil: "load" });
  await click('[data-tab="loads"]');
  check("the load survives an app restart", (await page.$$eval('[data-testid="load-row"]', (nodes) => nodes.length)) === 1);

  /* ---------------------------------------------------- 4. search */
  console.log("search by plate");
  await page.type("#loadSearch", "1234");
  await new Promise((done) => setTimeout(done, 150));
  check("typing a plate keeps the rows that match", (await page.$$eval('[data-testid="load-row"]', (nodes) => nodes.length)) === 1);
  check("the search box keeps focus while typing", await page.evaluate(() => document.activeElement && document.activeElement.id === "loadSearch"));
  await page.type("#loadSearch", "9999");
  await new Promise((done) => setTimeout(done, 150));
  check("a plate that does not match empties the list", (await page.$$eval('[data-testid="load-row"]', (nodes) => nodes.length)) === 0);
  if (SHOTS) { await page.screenshot({ path: join(SHOTS, "flow-search-375.png") }); }

  check("no console errors", errors.length === 0, errors.slice(0, 3).join(" | "));

  await browser.close();
  server.close();
  if (failures.length) {
    console.log(`${failures.length} flow failure(s)`);
    process.exit(1);
  }
  console.log("every add flow works and survives a restart");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
