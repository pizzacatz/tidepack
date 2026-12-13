// Optional browser regression test. Run with Playwright and Chromium installed.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const url =
  process.argv[2] ?? pathToFileURL(path.join(__dirname, "index.html")).href;

async function testTable(browser, width, height, count) {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e));
  page.setDefaultTimeout(15000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  try {
    const cold = width === 390;
    if (cold) await page.route("**/art/restored.png", (r) => r.abort());
    await page.goto(url);
    await page.getByText("Play on this device").click();
    await click("Control every seat");
    await page.selectOption("#count", String(count));
    await click("Start race");
    if (cold) {
      await page.getByText("Board artwork could not load").waitFor();
      assert.equal(await page.locator(".bar").count(), 0);
      await page.unroute("**/art/restored.png");
      await click("Retry");
    }
    await page.locator(".bar.ready").waitFor();
    const track = await page.locator(".track").boundingBox();
    assert(track.width >= 300);
    assert(track.y >= 0 && track.y + track.height <= height);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.equal(await page.locator(".rack .seat").count(), count);
    assert.equal(await page.locator(".seat .handshake").count(), 0);
    await page.locator(".hand .card").first().click();
    for (const [id, label] of [
      ["#pile0", "First"],
      ["#pile1", "Last"],
    ]) {
      assert.equal(
        await page
          .locator(id)
          .evaluate((el) => getComputedStyle(el, "::after").content),
        JSON.stringify(label),
      );
    }
    assert.equal(await page.locator(".caption").count(), 0);
    await page.keyboard.press("Escape");
    await page.click(".tileButton");
    await page.locator(".spot.target").first().click();
    assert.equal(await page.locator(".popupTile .tile").count(), 2);
    await page.keyboard.press("Escape");
    if (count >= 6) {
      await page.click("#partnerCard");
      assert.equal(await page.locator(".seat.target").count(), count - 1);
      await page.locator(".seat.target").first().click();
      await page.locator(".seat .paired").first().waitFor();
      assert.equal(await page.locator(".seat .paired").count(), 2);
    }
    await click("Table controls");
    await click("End game");
    await click("Cancel");
    assert.equal(await page.locator(".track").count(), 1);
    assert.deepEqual(errors, []);
    console.log(width, height, "passed");
  } finally {
    await page.close();
  }
}
(async () => {
  const browser = await chromium.launch();
  try {
    for (const layout of [
      [1920, 1080, 4],
      [1366, 768, 8],
      [844, 390, 8],
      [390, 844, 4],
    ])
      await testTable(browser, ...layout);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
