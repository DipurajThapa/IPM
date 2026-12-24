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
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your property. Our responsibility.");
    await expect(page.getByRole("link", { name: /^Sales$/i })).toHaveCount(0);

    // Verify new header navigation links & redesigned homepage sections
    for (const label of ["Home", "Property Management", "Rentals", "Blog", "About Us", "Register", "Login"]) {
      await expect(page.getByRole("link", { name: label }).first()).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: "Let us manage your property" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Residential complexes we serve/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Rental Seekers" })).toBeVisible();
    await page.getByRole("tab", { name: "Rental Seekers" }).click();
    await expect(page.getByText("Schedule property visits")).toBeVisible();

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

    // /rentals (F14), /about, /blog, /register
    await page.goto("/rentals");
    await expect(page.getByRole("heading", { name: /Available Rentals/i })).toBeVisible();
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Joka");
    await page.goto("/blog");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Joka");
    await page.goto("/register");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Choose your journey");

    // Unauthenticated portal guards (/admin, /owner, /tenant, /vendor)
    for (const route of ["/admin", "/owner", "/tenant", "/vendor"]) {
      await page.goto(route);
      await expect(page.getByText("Sign In Required")).toBeVisible();
    }

    expect(consoleErrors).toEqual([]);
  });

  test("Cross-role authenticated portal journeys: Admin, Owner, Tenant, and Vendor", async ({ page }) => {
    const signIn = async (email: string, password: string) => {
      await page.goto("/account");
      const signOutBtn = page.getByRole("button", { name: "Sign Out" });
      const emailInput = page.locator("#login-email");
      await Promise.race([
        signOutBtn.waitFor({ state: "visible" }),
        emailInput.waitFor({ state: "visible" }),
      ]);
      if (await signOutBtn.isVisible()) {
        await signOutBtn.click();
        await emailInput.waitFor({ state: "visible" });
      }
      await emailInput.fill(email);
      await page.fill("#login-password", password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.getByText("Active Role Grants")).toBeVisible();
    };

    // 1. Admin Console (F44, F49, F50)
    await signIn("e2e-admin@ipm.local", "E2eAdminPassword!123");
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "IPM Operator Console" })).toBeVisible();
    await page.getByRole("button", { name: "Process / Replay Outbox" }).click();
    await expect(page.getByText("Outbox batch processed.")).toBeVisible();
    await page.getByRole("button", { name: /Preventive & Rules/i }).click();
    await page.getByRole("button", { name: "Save Default SLA Rule" }).click();
    await expect(page.getByText("SLA rule version saved.")).toBeVisible();

    // 2. Owner Portal (F26)
    await signIn("e2e-owner@ipm.local", "E2eOwnerPassword!123");
    await page.goto("/owner");
    await expect(page.getByRole("heading", { name: "Owner Portal" })).toBeVisible();
    await expect(page.getByText("E2E Residency").first()).toBeVisible();

    // 3. Tenant Portal (F25) + submit maintenance request
    await signIn("e2e-tenant@ipm.local", "E2eTenantPassword!123");
    await page.goto("/tenant");
    await expect(page.getByRole("heading", { name: "Tenant Portal" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "2027-01" })).toBeVisible();
    await page.getByPlaceholder("Describe the issue...").fill("Bathroom faucet dripping");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText(/Service request logged/i)).toBeVisible();

    // 4. Vendor Portal (F35 / F36)
    await signIn("e2e-vendor@ipm.local", "E2eVendorPassword!123");
    await page.goto("/vendor");
    await expect(page.getByRole("heading", { name: /Vendor/i })).toBeVisible();
    await expect(page.getByText("E2E Plumbing Fix")).toBeVisible();
  });
});
