import { expect, test } from "@playwright/test";

test.describe("T26 Browser E2E: Public Website, Brand System, Accessibility & Portals", () => {
  test("Public pages, responsive nav, Ibhan brand assets, and validation states", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("422 (Unprocessable Entity)")) {
        consoleErrors.push(msg.text());
      }
    });

    // Desktop 1280x800
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    // F01 & F57: Verify Ibhan headline & NO Sales tab
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your home, looked after");
    await expect(page.getByRole("link", { name: /^Sales$/i })).toHaveCount(0);

    // Verify supplied SVG wordmark & all 3 Nano Banana photographs loaded cleanly
    const imgStatuses = await page.evaluate(() =>
      Array.from(document.querySelectorAll("img")).map((img) => ({
        src: img.getAttribute("src"),
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }))
    );
    expect(imgStatuses.length).toBeGreaterThanOrEqual(4);
    for (const img of imgStatuses) {
      expect(img.complete).toBe(true);
      expect(img.naturalWidth).toBeGreaterThan(0);
    }

    // Tablet 848x800: Primary nav hidden, hamburger visible
    await page.setViewportSize({ width: 848, height: 800 });
    await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Open navigation menu" })).toBeVisible();

    // Mobile 375x812: Open and close mobile drawer
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.getByRole("navigation", { name: "Mobile" })).toBeVisible();
    await page.getByRole("button", { name: "Close navigation menu" }).click();
    await expect(page.getByRole("navigation", { name: "Mobile" })).toBeHidden();

    // /rent-out: Validation error + valid submission
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/rent-out");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Submission Failed" })).toBeVisible();

    await page.fill("#fullName", "Playwright Owner");
    await page.fill("#email", `pw-owner-${Date.now()}@example.com`);
    await page.check("#consent");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Enquiry Received")).toBeVisible();

    // /rentals (F14)
    await page.goto("/rentals");
    await expect(page.getByRole("heading", { name: /Available Rentals/i })).toBeVisible();

    // Unauthenticated portal guards (/admin, /owner, /tenant, /vendor)
    for (const route of ["/admin", "/owner", "/tenant", "/vendor"]) {
      await page.goto(route);
      await expect(page.getByText("Sign In Required")).toBeVisible();
    }

    expect(consoleErrors).toEqual([]);
  });
});
