const { chromium } = require("playwright-core");
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 930 },
    });
    page.on("pageerror", (e) => console.log(e.message));
    page.setDefaultTimeout(6000);
    await page.goto("http://localhost:5167");
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await page.locator("[name=password]").fill("PeachDemo27!");
    await click("Sign in");
    await page.waitForSelector("table");
    if ((await page.locator(".vacant").count()) !== 3)
      throw Error("Expected seeded openings");
    await click("Generate");
    await click("Generate recommendation");
    await page.waitForSelector(".notice", { timeout: 12000 });
    console.log(await page.locator(".notice").innerText());
    await click("Discard");
    await click("Team");
    await page.waitForSelector(".panel");
    await click("Sign out");
    await page.locator("[name=email]").fill("employee@shiftflow.test");
    await page.locator("[name=password]").fill("PeachDemo27!");
    await click("Sign in");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForSelector(".mobileList");
    console.log(await page.locator(".mobileList").innerText());
  } finally {
    await browser.close();
  }
})();
