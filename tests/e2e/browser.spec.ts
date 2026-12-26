import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, email: string, password: string, opens?: string) {
  await page.context().clearCookies();
  await page.goto("/account");
  await page.fill("#login-email", email);
  await page.fill("#login-password", password);
  await page.getByRole("button", { name: "Sign in" }).click();
  if (opens) await page.waitForURL(`**${opens}`);
}

/** Papers, ownership and the running agreement, saved by staff through the same addresses the desk uses. */
async function startManaging(page: Page, propertyId: string, run: string) {
  const send = (url: string, body: object) =>
    page.evaluate(async ([to, json]) => {
      const res = await fetch(to, { method: "POST", headers: { "Content-Type": "application/json" }, body: json });
      if (!res.ok) throw new Error(`${to} ${res.status} ${await res.text()}`);
      return res.json();
    }, [url, JSON.stringify(body)] as const);
  const { personId } = await send("/api/v1/admin/invitations", { fullName: "Visit Test Owner", email: `owner-${run}@example.com`, role: "owner", scopeType: "property", scopeId: propertyId });
  const flat = `/api/v1/properties/${propertyId}`;
  const { ownershipId } = await send(`${flat}/ownerships`, { action: "add", personId, relationshipType: "owner" });
  await send(`${flat}/ownerships`, { action: "verify", ownershipId, decision: "verified" });
  const { documentId } = await send("/api/v1/documents", { classification: "agreement", ownerEntityType: "property", ownerEntityId: propertyId, originalFilename: "signed.pdf", mimeType: "application/pdf", contentBase64: Buffer.from("%PDF Signed").toString("base64") });
  const { agreementId } = await send(`${flat}/agreements`, { action: "create", ownerPersonId: personId, serviceScope: "full_management", feeType: "percentage", feeValue: 8, signedDocumentId: documentId });
  await send(`${flat}/agreements`, { action: "activate", agreementId });
}

test.describe("website and signed-in pages in a browser", () => {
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
    await expect(page.getByRole("heading", { level: 1 })).toContainText("property management in Joka");
    await expect(page.getByRole("link", { name: /^Sales$/i })).toHaveCount(0);

    // Verify new header navigation links & redesigned homepage sections
    for (const label of ["Property Management", "Rentals", "Blog", "About Us", "Register", "Login"]) {
      await expect(page.getByRole("link", { name: label }).first()).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: "Own a flat in Joka? Let’s talk" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Find flats" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "Looking for a Property Manager?" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Flats for rent in Joka, ready to visit" })).toBeVisible();
    await expect(page.getByAltText("Ibhan Property Management").first()).toHaveAttribute("src", /ibhan_wordmark_dark\.svg/);

    // Owner request: message when empty, reference when sent
    await page.getByRole("button", { name: "Send my request" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Enter your name" })).toBeVisible();
    await page.getByLabel("Your name").fill("Playwright Home Owner");
    await page.getByLabel("Phone or WhatsApp").fill("+91 90000 00001");
    await page.getByLabel(/Ibhan may store/).check();
    await page.getByRole("button", { name: "Send my request" }).click();
    await expect(page.getByRole("heading", { name: "Thank you. We will be in touch" })).toBeVisible();

    // The owner button opens the form where the visitor is, on phone and computer, and gives focus back
    for (const size of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(size);
      await page.goto("/about");
      const cta = page.getByRole("main").getByRole("link", { name: "Looking for a Property Manager?" });
      await cta.click();
      const popup = page.getByRole("dialog", { name: "Looking for a Property Manager?" });
      await expect(popup.getByLabel("Your name")).toBeVisible();
      await popup.getByLabel("Your name").fill("Kept Name");
      await page.keyboard.press("Escape");
      await expect(popup).toBeHidden();
      await expect(cta).toBeFocused();
      await cta.click();
      await expect(popup.getByLabel("Your name")).toHaveValue("Kept Name");
      await popup.getByRole("button", { name: "Close" }).click();
      await expect(popup).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }

    // Every logo and photo loads (scroll first, because lower photos load late)
    for (const img of await page.locator("img:visible").all()) await img.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => Array.from(document.images).every((img) => img.complete));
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
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("navigation", { name: "Mobile" })).toBeHidden();

    // Breadcrumbs lead back up, on a guide as on every inner page
    await page.goto("/blog/monsoon-prep-checklist-kolkata-flats");
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Joka guides" }).click();
    await expect(page).toHaveURL(/\/blog$/);

    // /rent-out: Validation error + valid submission
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/rent-out");
    const owner = page.locator("#list-form");
    await owner.getByRole("button", { name: "Send my request" }).click();
    await expect(owner.getByRole("alert")).toContainText("Enter your name");
    await owner.getByLabel("Your name").fill("Playwright Owner");
    await owner.getByLabel("Email", { exact: true }).fill(`pw-owner-${Date.now()}@example.com`);
    await owner.getByLabel(/Ibhan may store/).check();
    await owner.getByRole("button", { name: "Send my request" }).click();
    await expect(owner.getByRole("heading", { name: "Thank you. We will be in touch" })).toBeVisible();

    // /rentals (F14), /about, /blog, /register
    await page.goto("/rentals");
    await expect(page.getByRole("heading", { name: /Flats for rent in Joka/i, level: 1 })).toBeVisible();
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Joka");
    await page.goto("/blog");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Joka");
    await page.goto("/register");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("How would you like to start");

    // Unauthenticated portal guards (/admin, /owner, /tenant, /vendor)
    for (const route of ["/admin", "/owner", "/tenant", "/vendor"]) {
      await page.goto(route);
      await expect(page.getByRole("heading", { name: "Sign in first" })).toBeVisible();
    }

    expect(consoleErrors).toEqual([]);
  });

  test("Cross-role authenticated portal journeys: Admin, Owner, Tenant, and Vendor", async ({ page }) => {
    // Wrong password: a plain message, still on the page
    await signIn(page, "e2e-admin@ipm.local", "not-the-password");
    await expect(page.getByRole("alert").filter({ hasText: /password/i })).toBeVisible();

    // 1. Staff desk (F44, F49, F50)
    await signIn(page, "e2e-admin@ipm.local", "E2eAdminPassword!123", "/admin");
    await expect(page.getByRole("heading", { name: "Staff desk", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Send waiting items now" }).click();
    await expect(page.getByRole("button", { name: "Send waiting items now" })).toBeEnabled();
    await page.getByRole("button", { name: "Save these hours" }).click();
    await expect(page.getByText("Hours saved.")).toBeVisible();
    await page.goto("/owner");
    await expect(page.getByRole("heading", { name: "This page is not for your login" })).toBeVisible();

    // 2. Owner (F26)
    await signIn(page, "e2e-owner@ipm.local", "E2eOwnerPassword!123", "/owner");
    await expect(page.getByRole("heading", { name: "Your flat", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "B-101, E2E Residency" })).toBeVisible();

    // 3. Tenant (F25), with a repair request
    await signIn(page, "e2e-tenant@ipm.local", "E2eTenantPassword!123", "/tenant");
    await expect(page.getByRole("heading", { name: "Your home", level: 1 })).toBeVisible();
    await expect(page.getByText("January 2027").first()).toBeVisible();
    await page.getByLabel("What is wrong").fill("Bathroom faucet dripping");
    await page.getByRole("button", { name: "Send to Ibhan" }).click();
    await expect(page.getByText("We have it. You can follow it on this page.")).toBeVisible();

    // 4. Repairer (F35 / F36)
    await signIn(page, "e2e-vendor@ipm.local", "E2eVendorPassword!123", "/vendor");
    await expect(page.getByRole("heading", { name: "Your jobs" })).toBeVisible();
    await expect(page.getByText("E2E Plumbing Fix")).toBeVisible();
  });

  test("Staff list a flat; a renter finds it, books, moves and cancels a visit on a phone", async ({ page, browser }) => {
    test.setTimeout(120_000);
    const run = Date.now().toString(36);
    const complex = `Visit Test ${run}`;
    await signIn(page, "e2e-admin@ipm.local", "E2eAdminPassword!123", "/admin");
    await page.getByRole("button", { name: "Flats", exact: true }).click();
    await page.getByText("Add a flat on its own").click();
    const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add the flat" }) });
    await add.locator('select[name="complexId"]').selectOption("new");
    await add.getByLabel("Name of the complex").fill(complex);
    await add.getByLabel("Its address").fill("Joka, Kolkata");
    await add.getByLabel("Unit number").fill("Q-909");
    const [added] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/v1/properties") && r.request().method() === "POST"),
      add.getByRole("button", { name: "Add the flat" }).click(),
    ]);
    await startManaging(page, (await added.json()).propertyId, run);
    await expect(page.getByRole("heading", { name: `Q-909, ${complex}` })).toBeVisible();

    await page.getByLabel("What you saw").fill("Clean and dry. All taps run.");
    await page.getByRole("button", { name: "Save the visit" }).click();
    await expect(page.getByText("Visit saved.")).toBeVisible();

    // The unit number is refused, then the draft is saved with a photo
    const write = page.locator("form").filter({ has: page.getByRole("button", { name: "Save as a draft" }) });
    await write.getByLabel("Headline").fill("Quiet home in Q-909");
    await write.getByLabel("About the flat").fill("Two rooms that face the garden, with morning light.");
    await write.getByLabel("Rent a month, ₹").fill("21000");
    await write.getByLabel("Deposit, ₹").fill("42000");
    await write.getByLabel("Lift").check();
    await write.getByLabel("Photos of this flat").setInputFiles("public/images/vacant-flat.webp");
    await write.getByRole("button", { name: "Save as a draft" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "unit number" })).toBeVisible();
    await write.getByLabel("Headline").fill(`Quiet home ${run}`);
    await write.getByRole("button", { name: "Save as a draft" }).click();
    await page.getByText("Photos (1)").click();
    await expect(page.getByRole("img", { name: "Listing photo 1" })).toBeVisible();

    const [preview] = await Promise.all([page.waitForEvent("popup"), page.getByRole("link", { name: "Preview" }).click()]);
    await expect(preview.getByText("Only staff can see this page.")).toBeVisible();
    await preview.close();
    await expect(page.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Send to the owner" }).click();
    await page.getByText("The owner answered by phone or WhatsApp").click();
    await page.getByLabel("How and when").fill("By phone, test");
    await page.getByRole("button", { name: "Write down the answer" }).click();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(page.getByText("Published. Renters can see it now.")).toBeVisible();

    // The renter, on a phone, signed out
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: "http://127.0.0.1:3115" });
    const renter = await phone.newPage();
    await renter.goto("/rentals?bhk=2&maxRentInr=25000&has=lift&sort=rent");
    await renter.getByRole("link", { name: `2 BHK at ${complex}` }).click();
    await expect(renter.getByRole("heading", { level: 1 })).toHaveText(`Quiet home ${run}`);
    await expect(renter.getByRole("link", { name: "Book a visit" })).toBeInViewport();
    expect(await renter.content()).not.toContain("Q-909");
    const book = renter.locator("form").filter({ has: renter.getByRole("button", { name: "Book this visit" }) });
    await book.locator('select[name="startAt"]').selectOption({ index: 1 });
    await book.getByLabel("Your name").fill("Test Renter");
    await book.getByLabel("Phone or WhatsApp").fill(`+91 9${String(Date.now()).slice(-9)}`);
    await book.getByRole("checkbox", { name: /Visiting is free/ }).check();
    await book.getByRole("button", { name: "Book this visit" }).click();
    await expect(renter.getByText("Your visit is booked")).toBeVisible();
    await renter.getByRole("link", { name: "Move or cancel" }).click();
    const title = renter.getByRole("heading", { level: 2 }).first();
    const before = await title.textContent();
    await renter.getByText("Move to another time").click();
    await renter.getByLabel(/^Day/).selectOption({ index: 1 });
    await renter.locator('select[name="startAt"]').selectOption({ index: 1 });
    await renter.getByRole("button", { name: "Move the visit" }).click();
    await expect(renter.getByText("Your visit has moved.")).toBeVisible();
    await expect(title).not.toHaveText(before!);
    await renter.getByRole("button", { name: "Cancel the visit" }).click();
    await renter.getByRole("button", { name: "Yes, cancel the visit" }).click();
    await expect(renter.getByRole("heading", { name: "This visit is cancelled" })).toBeVisible();

    // The assistant offers the same flat, and passes on what it cannot answer
    await renter.goto("/rentals");
    await renter.getByRole("button", { name: "Ask Ibhan" }).click();
    const chat = renter.getByRole("dialog", { name: "Ask Ibhan" });
    await chat.getByLabel("Your question", { exact: true }).fill("2 bhk under 21000");
    await chat.getByRole("button", { name: "Send" }).click();
    await expect(chat.getByText(`2 BHK at ${complex}`)).toBeVisible();
    await chat.getByLabel("Your question", { exact: true }).fill("Is there a cricket club nearby?");
    await chat.getByRole("button", { name: "Send" }).click();
    await chat.getByLabel("Your name").fill("Curious Renter");
    await chat.getByLabel("Phone or WhatsApp").fill(`+91 8${String(Date.now()).slice(-9)}`);
    await chat.getByLabel(/Ibhan may store/).check();
    await chat.getByRole("button", { name: "Ask Ibhan to call me" }).click();
    await expect(chat.getByText("Ibhan has your details and your question.")).toBeVisible();

    // Staff see both, then take the flat off the site
    await page.getByRole("button", { name: /^Enquiries/ }).click();
    await page.reload();
    await page.getByRole("button", { name: /^Enquiries/ }).click();
    await expect(page.getByText("Is there a cricket club nearby?").first()).toBeVisible();
    await page.getByRole("button", { name: "Flats", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(complex) }).click();
    await page.getByRole("button", { name: "Take off the site" }).click();
    await page.getByRole("button", { name: "Yes, take off the site" }).click();
    await expect(page.getByText("Taken off the site.")).toBeVisible();
    await renter.goto(`/rentals?bhk=2`);
    await expect(renter.getByRole("link", { name: `2 BHK at ${complex}` })).toHaveCount(0);
    await phone.close();
  });
});
