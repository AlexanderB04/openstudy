import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";

const port = 1421;
const base = `http://localhost:${port}/tests/ui/fixture.html`;
const root = new URL("../..", import.meta.url).pathname;

const server = spawn(
  "pnpm",
  ["exec", "vite", "--port", String(port), "--strictPort"],
  {
    cwd: root,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  },
);

const logs = [];
server.stdout.on("data", (chunk) => logs.push(String(chunk)));
server.stderr.on("data", (chunk) => logs.push(String(chunk)));

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(base);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Vite did not start:\n${logs.join("")}`);
}

let passed = 0;
let failed = 0;

async function run(name, body) {
  const page = await browser.newPage({ viewport: { width: 1320, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  try {
    await page.addInitScript(() => {
      localStorage.setItem("openstudy.language", "de");
      localStorage.setItem("openstudy.theme", "light");
    });
    await page.goto(base);
    await page.waitForTimeout(600);
    await body(page);
    if (errors.length > 0) {
      throw new Error(`Page errors: ${errors.join(" | ")}`);
    }
    passed += 1;
    console.log(`✓ ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`✗ ${name}`);
    console.error(`  ${String(error).split("\n")[0]}`);
  } finally {
    await page.close();
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function openNote(page) {
  await page
    .getByRole("button", { name: /Vektoren und Räume/ })
    .first()
    .click();
  await page.waitForTimeout(1400);
}

let browser;

try {
  await waitForServer();
  browser = await chromium.launch({ channel: "chrome", headless: true });

  await run("Notiz zeigt Tabelle, Bild und Wikilink", async (page) => {
    await openNote(page);
    const editor = page.locator(".os-editor");

    assert((await editor.locator("td").count()) === 4, "table cells missing");
    assert((await editor.locator("img").count()) === 1, "image not hydrated");
    assert(
      (await editor.locator("a", { hasText: "Folgen und Grenzwerte" }).count()) ===
        1,
      "wikilink not expanded",
    );

    await editor
      .locator("a", { hasText: "Folgen und Grenzwerte" })
      .first()
      .click();
    await page.waitForTimeout(900);
    const title = await page.locator("input").first().inputValue();
    assert(title === "Folgen und Grenzwerte", `link opened ${title}`);
  });

  await run("Notiz lässt sich in einen anderen Kurs verschieben", async (page) => {
    await openNote(page);
    await page.getByRole("button", { name: "Verschieben" }).click();
    const dialog = page.getByRole("dialog");
    assert(await dialog.isVisible(), "move dialog did not open");
    assert(
      (await dialog.getByText("Analysis I").count()) === 1,
      "target course missing",
    );

    await dialog.getByRole("radio").first().check();
    await dialog.getByRole("button", { name: "Verschieben" }).click();
    await page.waitForTimeout(1200);

    const target = await page.evaluate(() => window.__movedTo);
    assert(
      target === "studium/b-sc-informatik/wise-2026-27/analysis-i",
      `unexpected move target: ${target}`,
    );
    assert(!(await page.getByRole("dialog").isVisible()), "dialog stayed open");
  });

  await run("PDF-Text auswählen, markieren und exportieren", async (page) => {
    await openNote(page);
    await page.getByRole("button", { name: "Skript", exact: true }).click();
    await page.waitForTimeout(1800);

    const span = page
      .locator(".pdf-text-layer span", { hasText: "Vektorraume" })
      .first();
    const box = await span.boundingBox();
    assert(box, "text layer has no selectable text");

    await page.mouse.move(box.x + 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2, {
      steps: 8,
    });
    await page.mouse.up();
    await page.waitForTimeout(300);

    const highlightButton = page.getByRole("button", { name: "Markieren" });
    assert(await highlightButton.isVisible(), "highlight button missing");
    await highlightButton.click();
    await page.waitForTimeout(900);

    const annotations = await page.evaluate(() => window.__annotations);
    assert((annotations?.highlights?.length ?? 0) === 2, "highlight not saved");
    assert(
      annotations.highlights.at(-1).text.includes("Vektorraume"),
      "selected text not stored",
    );

    await page.getByRole("button", { name: "PDF exportieren" }).click();
    await page.waitForTimeout(1500);

    const bytes = await page.evaluate(() => window.__pdfBytes);
    assert(Array.isArray(bytes) && bytes.length > 1000, "PDF was not written");
    const pdf = await PDFDocument.load(Uint8Array.from(bytes));
    assert(pdf.getPageCount() === 2, `expected comment page, got ${pdf.getPageCount()}`);
  });
} finally {
  if (browser) await browser.close();
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {
    server.kill("SIGTERM");
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
