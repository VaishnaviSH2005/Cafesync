import { devices, expect, test, type Browser, type Page } from "@playwright/test";
import QRCode from "qrcode";
import { E2E_ADMIN } from "./global-setup";

const run = Date.now().toString(36);
const CAFE = `E2E Kaapi ${run}`;
const OWNER = { email: `e2e-${run}@test.local`, password: "Sup3rSecret!", phone: `98${String(Date.now()).slice(-8)}` };

const GUEST_PHONE = "9812345678";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const png = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

// Set E2E_SHOTS to a folder to keep pictures of the payment screens.
const shot = async (page: Page, name: string) => {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png`, fullPage: true });
};

const next = (page: Page) => page.getByRole("button", { name: "Continue" }).click();
const signIn = async (browser: Browser, email: string, password: string) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Email or phone").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  return page;
};

test("a café registers, is approved, takes a table order and bills it", async ({ browser, page }) => {
  await test.step("register", async () => {
    await page.goto("/register");
    await page.getByLabel("Your full name").fill("E2E Owner");
    await page.locator("#ownerPhone").fill(OWNER.phone);
    await page.getByRole("button", { name: "Send code" }).click();
    const code = await page.getByText(/Your code is/).locator("b").innerText();
    await page.locator("#otp").fill(code);
    await page.getByRole("button", { name: "Verify", exact: true }).click();
    await expect(page.getByText("Verified", { exact: true })).toBeVisible();
    await page.locator("#ownerEmail").fill(OWNER.email);
    await page.locator("#password").fill(OWNER.password);
    await next(page);

    await page.locator("#name").fill(CAFE);
    await page.getByRole("button", { name: "South Indian" }).click();
    await page.locator('input[type="file"][aria-label="Logo"]').setInputFiles(png("logo.png"));
    await page.locator("#addressLine").fill("12, Test Road");
    await page.locator("#locality").fill("MCC B Block");
    await page.locator("#pincode").fill("577004");
    await page.getByRole("button", { name: "Add a contact number" }).click();
    await page.getByLabel("Contact number 1").fill(OWNER.phone);
    await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
    await next(page);

    await page.locator("#fssai").fill("11222333000111");
    await page.locator("#pan").fill("ABCDE1234F");
    await page.locator('input[type="file"][aria-label="Trade licence"]').setInputFiles(png("licence.png"));
    await page.locator('input[type="file"][aria-label="Owner ID proof"]').setInputFiles(png("id.png"));
    await expect(page.getByRole("button", { name: "Replace" })).toHaveCount(2);
    await next(page);

    await expect(page.getByRole("heading", { name: "How does your café run?" })).toBeVisible();
    await next(page);

    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Submit for approval" }).click();
    await page.waitForURL("**/dashboard**");
  });

  await test.step("super admin approves", async () => {
    const admin = await signIn(browser, E2E_ADMIN.email, E2E_ADMIN.password);
    await admin.goto(`/admin/cafes?q=${encodeURIComponent(CAFE)}`);
    await admin.getByRole("link", { name: CAFE }).first().click();
    await admin.waitForURL(/\/admin\/cafes\/[0-9a-f-]{36}/);
    await admin.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(admin.getByRole("button", { name: "Suspend…" })).toBeVisible();
    await admin.context().close();
  });

  const owner = await signIn(browser, OWNER.email, OWNER.password);

  await test.step("owner adds a dish", async () => {
    await owner.goto("/dashboard/menu");
    await owner.getByRole("button", { name: "Create your first category" }).click();
    await owner.getByPlaceholder("e.g. Tiffin").fill("Tiffin");
    await owner.getByRole("button", { name: "Save", exact: true }).click();
    await owner.getByRole("button", { name: "Add item", exact: true }).first().click();
    await owner.getByPlaceholder("Masala Dosa").fill("Benne Dose");
    await owner.getByPlaceholder("90", { exact: true }).fill("80");
    await owner.getByRole("button", { name: "Add to menu" }).click();
    await expect(owner.getByText("Benne Dose").first()).toBeVisible();
  });

  await test.step("UPI payments is a paid add-on that the platform switches on", async () => {
    await owner.goto("/dashboard/settings?tab=billing");
    await expect(owner.getByText(/Not included in the Free, Basic or Pro plan/)).toBeVisible();
    await expect(owner.getByPlaceholder("yourcafe@okaxis")).toHaveCount(0);
    await shot(owner, "upi-locked");

    const admin = await signIn(browser, E2E_ADMIN.email, E2E_ADMIN.password);
    await admin.goto(`/admin/cafes?q=${encodeURIComponent(CAFE)}`);
    await admin.getByRole("link", { name: CAFE }).first().click();
    await admin.getByRole("link", { name: "Manage features" }).click();
    await expect(admin.getByRole("heading", { name: /Basic features/ })).toBeVisible();
    await expect(admin.getByText("Always included")).toBeVisible();
    await admin.getByRole("switch", { name: "UPI payments" }).click();
    await expect(admin.getByRole("switch", { name: "UPI payments" })).toHaveAttribute("aria-checked", "true");
    await admin.context().close();
  });

  await test.step("owner uploads their payment scanner", async () => {
    await owner.goto("/dashboard/settings?tab=billing");
    const scanner = await QRCode.toBuffer("upi://pay?pa=e2ekaapi@okaxis&pn=E2E%20Kaapi", { width: 500 });
    const billing = owner.locator("section, div").filter({ has: owner.getByText("Your payment scanner", { exact: true }) }).last();
    await billing.locator('input[type="file"]').setInputFiles({ name: "scanner.png", mimeType: "image/png", buffer: scanner });
    // The UPI ID is read out of the picture, so the owner doesn't have to type it.
    await expect(owner.getByPlaceholder("yourcafe@okaxis")).toHaveValue("e2ekaapi@okaxis");
    await shot(owner, "upi-settings");
    await owner.getByRole("button", { name: "Save", exact: true }).first().click();
    await expect.poll(async () => (await (await owner.request.get("/api/v1/settings")).json()).billing.upiQrKey).toMatch(/^public\//);
  });

  await test.step("owner asks guests for their mobile number", async () => {
    await owner.goto("/dashboard/settings?tab=ordering");
    await owner.getByRole("switch", { name: "Ask guests for their mobile number" }).click();
    await owner.locator("section").filter({ has: owner.getByRole("heading", { name: "Ordering rules" }) }).getByRole("button", { name: "Save" }).click();
    await expect.poll(async () => (await (await owner.request.get("/api/v1/settings")).json()).requirePhone).toBe(true);
  });

  // The tables asked for at registration exist as soon as the café is approved.
  const { tables } = (await (await owner.request.get("/api/v1/tables")).json()) as { tables: { number: number; token: string }[] };
  expect(tables).toHaveLength(8);

  const phone = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage();
  await test.step("guest orders from the table", async () => {
    await phone.goto(`/t/${tables[0].token}`);
    // The café asks for a mobile number first: the menu stays hidden until one is given.
    await expect(phone.getByRole("heading", { name: "Enter your mobile number" })).toBeVisible();
    await expect(phone.getByRole("button", { name: "Add Benne Dose" })).toHaveCount(0);
    await shot(phone, "phone-gate");
    await phone.getByLabel("Mobile number").fill("12345");
    await phone.getByRole("button", { name: "Continue" }).click();
    await expect(phone.getByText("Enter a valid 10-digit mobile number")).toBeVisible();
    await phone.getByLabel("Mobile number").fill(GUEST_PHONE);
    await phone.getByRole("button", { name: "Continue" }).click();
    await phone.getByRole("button", { name: "Add Benne Dose" }).click();
    // Food-app stepper: add one more, take it off again, and the bottom bar is there.
    await phone.getByRole("button", { name: "Add Benne Dose" }).click();
    await phone.getByRole("button", { name: "Remove one Benne Dose" }).click();
    await expect(phone.getByRole("button", { name: /1 item.*View cart/ })).toBeVisible();
    await expect(phone.getByRole("button", { name: "Waiter" })).toBeVisible();
    if (process.env.E2E_SHOTS) await phone.screenshot({ path: `${process.env.E2E_SHOTS}/guest-app.png` });
    await phone.getByRole("button", { name: /View cart/ }).click();
    await phone.getByRole("button", { name: "Place order" }).click();
    await expect(phone.getByRole("heading", { name: "Your orders" })).toBeVisible();
    await expect(phone.getByRole("heading", { name: "Your bill" })).toBeVisible();
    // The café sees the number on the order itself, ready to call.
    await owner.goto("/dashboard/orders");
    await expect(owner.getByRole("link", { name: `+91${GUEST_PHONE}` })).toBeVisible();
    await shot(owner, "phone-on-order");
  });

  await test.step("guest pays by UPI and tells the staff", async () => {
    await expect(phone.getByRole("link", { name: /Pay with a UPI app/ })).toHaveAttribute("href", /^upi:\/\/pay\?pa=e2ekaapi(@|%40)okaxis.*am=/);
    await phone.getByText("Show the café's scanner").click();
    await expect(phone.getByRole("img", { name: "Payment scanner" })).toBeVisible();
    await shot(phone, "upi-guest");
    await phone.getByRole("button", { name: "I've paid by UPI" }).click();
    await expect(phone.getByRole("button", { name: /Staff told/ })).toBeDisabled();

    await owner.goto("/dashboard/orders");
    await expect(owner.getByText(/Table 1 · says they paid by UPI/)).toBeVisible();
    await shot(owner, "upi-staff");
  });

  await test.step("counter raises the bill and records the UPI payment", async () => {
    await owner.goto("/dashboard/billing");
    await expect(owner.getByText("Says they paid by UPI — check your app")).toBeVisible();
    await owner.getByRole("link", { name: /Table 1\b/ }).click();
    await owner.getByRole("button", { name: "Raise bill" }).click();
    await owner.getByRole("button", { name: "UPI", exact: true }).click();
    await owner.getByRole("button", { name: /^Received ₹/ }).click();
    await expect(owner.getByText("Paid. The table is free.")).toBeVisible();
  });

  await test.step("guest sees the receipt and rates the visit", async () => {
    await expect(phone.getByText("Your bill is settled. Thank you!")).toBeVisible({ timeout: 60_000 });
    await phone.getByRole("radio", { name: "5 stars" }).click();
    await phone.getByRole("button", { name: "Send rating" }).click();
    await expect(phone.getByText("Thanks for your feedback!")).toBeVisible();
  });

  await test.step("the number the guest gave is saved under Customers", async () => {
    await owner.goto("/dashboard/customers");
    await expect(owner.getByText(`+91${GUEST_PHONE}`)).toBeVisible();
  });

  await test.step("staff switch a dish off when it runs out, and back on", async () => {
    await owner.goto("/dashboard/orders");
    await owner.getByRole("button", { name: "Stock" }).click();
    await expect(owner.getByRole("heading", { name: "Stock" })).toBeVisible();
    await owner.getByRole("switch", { name: "Benne Dose available" }).click();
    await expect(owner.getByText("Benne Dose is marked sold out")).toBeVisible();
    await expect(owner.getByText("Sold out", { exact: true }).first()).toBeVisible();
    await shot(owner, "stock-panel");
    await owner.getByRole("switch", { name: "Benne Dose available" }).click();
    await expect(owner.getByText("Benne Dose is back on the menu")).toBeVisible();
  });

  await test.step("taking an order is a page of its own, and choosing a table is optional", async () => {
    await owner.goto("/dashboard/orders");
    await owner.getByRole("link", { name: "New order" }).click();
    await owner.waitForURL("**/dashboard/orders/new");
    await expect(owner.getByRole("heading", { name: "New order" })).toBeVisible();
    // No side menu on this page: the menu gets the whole width, and nothing is a pop-up.
    await expect(owner.getByRole("navigation", { name: "Dashboard" })).toHaveCount(0);
    await expect(owner.getByRole("dialog")).toHaveCount(0);
    // First, with a table.
    await owner.getByLabel(/^Table/).selectOption({ index: 1 });
    await owner.getByRole("button", { name: "Add Benne Dose" }).click();
    await shot(owner, "new-order-page");
    await owner.getByRole("button", { name: "Send to kitchen" }).click();
    await owner.waitForURL("**/dashboard/orders");
    // Then with no table at all.
    await owner.getByRole("link", { name: "New order" }).click();
    await owner.waitForURL("**/dashboard/orders/new");
    await owner.getByRole("button", { name: "Add Benne Dose" }).click();
    await owner.getByRole("button", { name: "Place order (no table)" }).click();
    await owner.waitForURL("**/dashboard/orders");
  });

  await test.step("room service: the platform allows it, then the café adds rooms", async () => {
    await owner.goto("/dashboard");
    await expect(owner.getByRole("link", { name: "Rooms" })).toHaveCount(0); // not allowed yet
    const admin = await signIn(browser, E2E_ADMIN.email, E2E_ADMIN.password);
    await admin.goto(`/admin/cafes?q=${encodeURIComponent(CAFE)}`);
    await admin.getByRole("link", { name: CAFE }).first().click();
    await admin.getByRole("link", { name: "Manage features" }).click();
    await expect(admin.getByRole("heading", { name: /Extra features/ })).toBeVisible();
    await shot(admin, "admin-features");
    await admin.getByRole("switch", { name: "Room service (rooms)" }).click();
    await expect(admin.getByRole("switch", { name: "Room service (rooms)" })).toHaveAttribute("aria-checked", "true");
    await admin.context().close();

    await owner.goto("/dashboard/rooms");
    await owner.getByRole("button", { name: "Add rooms" }).first().click();
    await owner.getByLabel("Room numbers or names").fill("101-103");
    await owner.getByRole("button", { name: "Add", exact: true }).click();
    await expect(owner.getByRole("heading", { name: "Room 103" })).toBeVisible();
    await expect(owner.getByAltText("QR code for Room 101")).toBeVisible();
    await shot(owner, "rooms");
  });

  await test.step("a café with no tables takes orders through takeaway tokens", async () => {
    await owner.goto("/dashboard/tables");
    await expect(owner.getByRole("heading", { name: /Takeaway & counter orders/ })).toBeVisible();
    for (let i = 0; i < 2; i++) await owner.getByRole("button", { name: "More tokens" }).click();
    await owner.getByRole("button", { name: "Save", exact: true }).last().click();
    await expect(owner.getByText("2 takeaway tokens ready")).toBeVisible();
    await expect(owner.getByAltText("Takeaway QR code")).toBeVisible();
    await shot(owner, "takeaway-card");
    const url = new URL(((await (await owner.request.get("/api/v1/takeaway")).json()) as { url: string }).url).pathname; // the e2e server is not on the production address
    expect(url).toMatch(/\/o\/[a-z0-9-]+$/);

    const guest = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage();
    await guest.goto(url);
    await expect(guest.getByText("Your takeaway token: Token 1")).toBeVisible();
    // Takeaway guests must give their mobile number before the menu opens, whatever the café's own setting.
    await expect(guest.getByRole("heading", { name: "Enter your mobile number" })).toBeVisible();
    await expect(guest.getByRole("button", { name: "Add Benne Dose" })).toHaveCount(0);
    await shot(guest, "takeaway-guest");
    // A second guest gets the next token, never the same one.
    const guest2 = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage();
    await guest2.goto(url);
    await expect(guest2.getByText("Your takeaway token: Token 2")).toBeVisible();
  });

  await test.step("a second floor gets its own plan", async () => {
    expect((await owner.request.post("/api/v1/zones", { data: { name: "Terrace" }, headers: { origin: new URL(owner.url()).origin } })).status()).toBe(201);
    await owner.goto("/dashboard/tables");
    await expect(owner.getByRole("tab", { name: /Terrace · 0/ })).toBeVisible();
    await owner.getByRole("tab", { name: /Terrace/ }).click();
    await owner.getByRole("button", { name: "Add tables" }).first().click();
    await owner.getByLabel("How many tables?").fill("2");
    await owner.getByRole("button", { name: "Add 2 tables" }).click();
    await expect(owner.getByRole("tab", { name: /Terrace · 2/ })).toBeVisible();
    await shot(owner, "floors");
  });

  await test.step("combo and printable QR card", async () => {
    const headers = { origin: new URL(owner.url()).origin };
    const { categories } = (await (await owner.request.get("/api/v1/menu")).json()) as { categories: { id: string }[] };
    expect((await owner.request.post("/api/v1/menu/items", { data: { categoryId: categories[0].id, name: "Filter Coffee", pricePaise: 3000 }, headers })).status()).toBe(201);
    await owner.goto("/dashboard/menu");
    await owner.getByRole("button", { name: "Combo" }).click();
    await owner.getByRole("button", { name: /Pick any 2/ }).click();
    await owner.getByLabel("Combo name").fill("Breakfast combo");
    await owner.getByLabel("Price (₹)").fill("99");
    await owner.getByRole("dialog").getByRole("button", { name: "Benne Dose" }).click();
    await owner.getByRole("dialog").getByRole("button", { name: "Filter Coffee" }).click();
    await shot(owner, "combo");
    await owner.getByRole("button", { name: "Add combo" }).click();
    await expect(owner.getByText("Breakfast combo is on the menu")).toBeVisible();

    await owner.goto("/dashboard/tables/qr");
    await expect(owner.getByText("Contactless dining & instant ordering").first()).toBeVisible();
    await owner.emulateMedia({ media: "print" });
    if (process.env.E2E_SHOTS) await owner.pdf({ path: `${process.env.E2E_SHOTS}/qr-cards.pdf`, format: "A4", printBackground: true });
    await owner.emulateMedia({ media: "screen" });
  });

  await test.step("print buttons, and pay first for takeaway", async () => {
    await owner.goto("/dashboard/tables");
    await owner.getByRole("link", { name: "Print", exact: true }).first().click();
    await expect(owner).toHaveURL(/tables\/qr\?only=takeaway/);
    await expect(owner.locator("article")).toHaveCount(1);

    await owner.goto("/dashboard/settings?tab=ordering");
    await owner.getByText("Pay first for takeaway orders").click();
    const saved = owner.waitForResponse((r) => r.url().includes("/api/v1/settings") && r.request().method() === "PATCH");
    await owner.getByRole("button", { name: "Save" }).nth(1).click(); // the Ordering rules card
    expect((await saved).status()).toBe(200);
    await shot(owner, "pay-first-setting");

    const headers = { origin: new URL(owner.url()).origin };
    expect((await owner.request.put("/api/v1/takeaway", { data: { slots: 3 }, headers })).status()).toBe(200);
    const url = new URL(((await (await owner.request.get("/api/v1/takeaway")).json()) as { url: string }).url).pathname;
    const guest = await (await owner.context().browser()!.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await guest.goto(new URL(url, owner.url()).href);
    await guest.waitForURL(/\/t\//);
    const token = new URL(guest.url()).pathname.split("/").pop()!;
    const menu = (await (await owner.request.get("/api/v1/menu")).json()) as { categories: { items: { id: string; name: string }[] }[] };
    const coffee = menu.categories.flatMap((c) => c.items).find((i) => i.name === "Filter Coffee")!;
    expect((await guest.request.post(`/api/public/tables/${token}/orders`, { data: { items: [{ itemId: coffee.id, quantity: 1 }], guestPhone: "9812345671" }, headers })).status()).toBeLessThan(300);

    await owner.goto("/dashboard/orders");
    await shot(owner, "pay-first-order");
    await owner.getByRole("link", { name: "Take payment" }).first().click();
    await expect(owner).toHaveURL(/dashboard\/billing\//);
    await shot(owner, "pay-first-bill");
    await guest.context().close();
  });
});
