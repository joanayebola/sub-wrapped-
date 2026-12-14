import { expect, test, type Page } from "@playwright/test";

const PUBLICATION = process.env.E2E_PUBLICATION ?? "simonw.substack.com";

const alert = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

async function noHorizontalScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(scroll).toBeLessThanOrEqual(client);
}

test("landing page is usable and honest", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("footer").getByText(/not affiliated with, endorsed by or sponsored by Substack/)).toBeVisible();
  await expect(page.getByText(/made up, and so are its numbers/)).toBeVisible();
  await noHorizontalScroll(page);
  await page.getByRole("button", { name: "Make my Wrapped" }).click();
  await expect(alert(page)).toContainText("Paste your publication");
});

test("explains addresses it can't use", async ({ page }) => {
  await page.goto(`/generate?url=${encodeURIComponent("http://169.254.169.254/latest/meta-data")}`);
  await expect(alert(page)).toContainText(/can't be used/);
  await page.goto(`/generate?url=${encodeURIComponent("https://substack.com/home")}`);
  await expect(alert(page)).toContainText(/Substack app/);
});

test("reports and share links that don't exist are 404s", async ({ page }) => {
  // No owner cookie: rejected before rendering, with a real 404.
  expect((await page.goto("/wrapped/00000000-0000-4000-8000-000000000000"))?.status()).toBe(404);
  expect((await page.goto("/w/NOT_A_SLUG"))?.status()).toBe(404);
  // Well-formed but unknown: decided while streaming, so the not-found page renders (noindex).
  await page.goto("/w/no-such-link-2026-abcdefgh");
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
});

test.describe("@network full flow", () => {
  test.use({ reducedMotion: "reduce" });

  test("generate, navigate, share and revoke", async ({ page, browser, isMobile }) => {
    await page.goto("/");
    await page.getByLabel("Your Substack address").fill(PUBLICATION);
    await page.getByRole("button", { name: "Make my Wrapped" }).click();
    await expect(page.getByRole("heading", { name: "Is this you?" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Read my archive" }).click();
    await page.waitForURL(/\/wrapped\/[0-9a-f-]{36}$/, { timeout: 90_000 });
    await noHorizontalScroll(page);

    const carousel = page.locator('[aria-roledescription="carousel"]');
    const current = page.locator('[aria-current="step"]');
    await expect(current).toHaveAccessibleName(/Slide 1 of/);

    // Keyboard
    await page.keyboard.press("ArrowRight");
    await expect(current).toHaveAccessibleName(/Slide 2 of/);
    await page.keyboard.press("ArrowLeft");
    await expect(current).toHaveAccessibleName(/Slide 1 of/);
    // Tap on the right side advances
    const box = (await carousel.boundingBox())!;
    if (isMobile) await page.touchscreen.tap(box.x + box.width * 0.85, box.y + box.height / 2);
    else await page.mouse.click(box.x + box.width * 0.85, box.y + box.height / 2);
    await expect(current).toHaveAccessibleName(/Slide 2 of/);
    // Buttons
    await page.getByRole("button", { name: "Previous slide" }).click();
    await expect(current).toHaveAccessibleName(/Slide 1 of/);

    // Reduced motion: reveal animations are effectively instant.
    const duration = await page.evaluate(() => {
      const el = document.querySelector(".sw-reveal");
      return el ? parseFloat(getComputedStyle(el).animationDuration) : 0;
    });
    expect(duration).toBeLessThan(0.05);

    // Last slide offers replay
    await page.keyboard.press("End");
    await expect(page.getByRole("button", { name: "Replay" })).toBeVisible();

    // A card downloads as a real PNG
    const reportId = page.url().split("/wrapped/")[1];
    const card = await page.request.get(`/api/cards/${reportId}/intro?format=story`);
    expect(card.status()).toBe(200);
    expect(card.headers()["content-type"]).toBe("image/png");

    // Private import: preview, apply, and the private slide stays out of shares by default.
    const rows = ["email,active_subscription,created_at", "early@example.com,false,2025-03-01"];
    for (let i = 0; i < 24; i++) rows.push(`reader${i}@example.com,${i < 4},2026-${String((i % 11) + 1).padStart(2, "0")}-10`);
    await page.goto(`/wrapped/${reportId}/enhance`);
    await page.getByLabel("Subscriber CSV").setInputFiles({ name: "subscribers.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\n")) });
    await page.getByRole("button", { name: "Check the file" }).click();
    await expect(page.getByText("Nothing is saved yet")).toBeVisible();
    await page.getByRole("button", { name: "Add to my Wrapped" }).click();
    await expect(page.getByText(/Added\. Your Wrapped now includes subscriber slides/)).toBeVisible();
    await page.goto(`/wrapped/${reportId}/summary`);
    await expect(page.getByText("Joined in the period")).toBeVisible();

    // Share, view as a stranger, revoke
    await page.goto(`/wrapped/${reportId}/share`);
    await expect(page.getByLabel(/Include my subscriber numbers/)).not.toBeChecked();
    await page.getByRole("button", { name: /Make a link/ }).click();
    const link = await page.getByLabel("Share link").inputValue();
    const stranger = await browser.newContext();
    const sp = await stranger.newPage();
    expect((await sp.goto(link))?.status()).toBe(200);
    await expect(sp.getByRole("link", { name: "Make my Wrapped" })).toBeVisible();
    expect(await sp.content()).not.toMatch(/subscriber/i);
    // The stranger cannot open the private report, its summary or its cards.
    expect((await sp.goto(`/wrapped/${reportId}`))?.status()).toBe(404);
    expect((await sp.request.get(`/api/cards/${reportId}/intro?format=story`)).status()).toBe(404);
    // Even with an owner cookie of their own, it isn't theirs.
    await sp.goto("/");
    await sp.evaluate(async () => {
      await fetch("/api/jobs", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    });
    await stranger.addCookies([{ name: "sw_owner", value: "x".repeat(43), url: sp.url() }]);
    await sp.goto(`/wrapped/${reportId}/summary`);
    await expect(sp.getByRole("heading", { name: "Nothing here" })).toBeVisible();
    await expect(sp.getByText("Every number, and where it came from")).toHaveCount(0);

    await page.reload();
    await page.getByRole("button", { name: "Revoke" }).first().click();
    await expect(page.getByText("No active links")).toBeVisible();
    await sp.goto(link);
    await expect(sp.getByRole("heading", { name: "Nothing here" })).toBeVisible();
    await stranger.close();
  });
});
