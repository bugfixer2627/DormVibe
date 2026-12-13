import assert from "node:assert/strict";
import { test } from "node:test";
import { launch, serve } from "./harness.mjs";

for (const engine of ["firefox", "webkit"]) {
  test(`${engine} opens the standalone workspace and shopping list`, { timeout: 45000 }, async t => {
    const origin = await serve(t, true);
    const browser = await launch(t, engine);
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const external = [];
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && url.pathname.startsWith("/preview/")) return route.continue();
      external.push(url.origin);
      return route.abort();
    });
    await page.goto(origin + "/preview/");
    await page.getByRole("link", { name: "Explore Demo" }).click();
    await page.getByRole("heading", { name: "Cozy Dorm", exact: true }).waitFor();
    await page.getByRole("link", { name: "Shopping List" }).click();
    await page.getByRole("heading", { name: "Shopping List" }).waitFor();
    await page.locator(".dv-shopping-items li").first().waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
  });
}
