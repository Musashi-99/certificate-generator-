import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { pdfText } from "../../src/server/pdf/raster";

test.describe.configure({ mode: "serial" });

const PASSWORD = "correct horse battery staple";
let admin: Page;
let professor: Page;
let visitor: Page;
let certificateNumber = "";
let certificateUrl = "";

const newPage = async (browser: Browser) => (await browser.newContext({ acceptDownloads: true })).newPage();

async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

async function setPasswordAndSignIn(page: Page, link: string, email: string) {
  await page.goto(link);
  await page.getByLabel("New password").fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save password" }).click();
  await page.getByRole("status").getByRole("link", { name: "Sign in" }).click();
  await page.getByLabel("ID or email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

async function downloadFrom(page: Page, linkName: string) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: linkName }).click()]);
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
}

test.beforeAll(async ({ browser }) => {
  [admin, professor, visitor] = await Promise.all([newPage(browser), newPage(browser), newPage(browser)]);
});

test("Scenario A: setup, single issuance and public verification", async () => {
  const { adminLink } = JSON.parse(readFileSync(".e2e/state.json", "utf8"));
  await visitor.goto("/login");
  await accessible(visitor);
  await setPasswordAndSignIn(admin, adminLink, "admin@example.test");

  await admin.goto("/laboratories");
  for (const [name, code] of [
    ["IEDC Lab", "IEDC"],
    ["Second Lab", "SEC"],
  ]) {
    await admin.getByLabel("Name").fill(name);
    await admin.getByLabel("Code").fill(code);
    await admin.getByRole("button", { name: "Create laboratory" }).click();
    await expect(admin.getByRole("link", { name })).toBeVisible();
  }

  await admin.goto("/programmes");
  for (const programme of ["Summer Internship", "Winter Internship"]) {
    await admin.getByLabel("Laboratory").selectOption({ label: "IEDC Lab" });
    await admin.getByLabel("Programme name").fill(programme);
    await admin.getByRole("button", { name: "Add programme" }).click();
    await expect(admin.getByRole("cell", { name: programme })).toBeVisible();
  }

  await admin.goto("/templates");
  await admin.getByLabel("Laboratory").selectOption({ label: "IEDC Lab" });
  await admin.getByLabel("Template name").fill("Internship certificate");
  await admin.getByLabel("File or ZIP").setInputFiles(".e2e/template.pdf");
  await admin.getByRole("button", { name: "Upload template" }).click();
  await admin.waitForURL(/\/templates\/[a-z0-9]+$/);

  const layout: [string, number, number, number, number][] = [
    ["recipient_name", 121, 220, 600, 56],
    ["programme_name", 121, 318, 600, 30],
    ["start_date", 216, 364, 185, 22],
    ["end_date", 446, 364, 185, 22],
    ["certificate_number", 590, 45, 210, 18],
    ["qr_code", 700, 450, 90, 90],
  ];
  for (const [key, x, y, width, height] of layout) {
    await admin.getByLabel("Add field").selectOption(key);
    await admin.getByRole("button", { name: "Add", exact: true }).click();
    await admin.getByLabel("Width").fill(String(width));
    await admin.getByLabel("Height", { exact: true }).fill(String(height));
    await admin.getByLabel("X", { exact: true }).fill(String(x));
    await admin.getByLabel("Y", { exact: true }).fill(String(y));
  }
  // Keyboard positioning: an arrow key nudges the focused field by one point.
  await admin.getByRole("button", { name: "Student name field" }).press("ArrowDown");
  await expect(admin.getByLabel("Y", { exact: true })).toHaveValue("221");
  // Drag and drop moves it too, and undo restores it.
  const box = (await admin.getByRole("button", { name: "Student name field" }).boundingBox())!;
  await admin.mouse.move(box.x + 20, box.y + 10);
  await admin.mouse.down();
  await admin.mouse.move(box.x + 20, box.y + 40, { steps: 5 });
  await admin.mouse.up();
  // The distance in points depends on the zoom level, so only the direction and size range are fixed.
  expect(Number(await admin.getByLabel("Y", { exact: true }).inputValue())).toBeGreaterThan(245);
  await admin.getByRole("button", { name: "Undo" }).click();
  await expect(admin.getByLabel("Y", { exact: true })).toHaveValue("221");

  await admin.getByRole("button", { name: "Save layout" }).click();
  await expect(admin.getByText("Layout saved")).toBeVisible();
  await admin.reload();
  await admin.getByRole("button", { name: "Student name", exact: true }).click();
  await expect(admin.getByLabel("Y", { exact: true })).toHaveValue("221");
  await admin.getByRole("button", { name: "Preview" }).click();
  await expect(admin.getByAltText("Watermarked sample certificate")).toBeVisible();
  await admin.getByRole("button", { name: "Close" }).click();
  await admin.getByLabel("The institution has approved").check();
  await admin.getByRole("button", { name: "Activate this version" }).click();
  await expect(admin.getByText("This version is active")).toBeVisible();

  await admin.goto("/professors");
  const invite = admin.locator("section").filter({ hasText: "Invite a person" });
  await invite.getByLabel("Full name").fill("Prof Rao");
  await invite.getByLabel("Institutional email").fill("rao@example.test");
  await invite.getByLabel("Role").selectOption("PROFESSOR");
  await invite.getByRole("group", { name: "Assigned laboratories" }).getByLabel("IEDC Lab").check();
  await invite.getByRole("button", { name: "Send invitation" }).click();
  const link = await invite.getByLabel("One-time link").inputValue();
  await setPasswordAndSignIn(professor, link, "rao@example.test");
  await accessible(professor);

  await professor.goto("/issue");
  await professor.getByLabel("Template").selectOption({ index: 1 });
  await professor.getByLabel("Student full name").fill("Meera Krishnan");
  await professor.getByLabel("Programme / activity").selectOption({ label: "Summer Internship" });
  await professor.getByLabel("Start date").fill("2026-05-18");
  await professor.getByLabel("End date").fill("2026-07-31");
  await professor.getByRole("button", { name: "Preview" }).click();
  await expect(professor.getByAltText("Watermarked certificate preview")).toBeVisible();
  await accessible(professor);
  await professor.getByRole("button", { name: "Issue Certificate" }).click();
  await professor.getByRole("button", { name: "Confirm and issue" }).click();
  certificateNumber = (await professor.getByRole("status").locator("strong").textContent())!;
  expect(certificateNumber).toMatch(/^IEDC-\d{4}-[A-Z0-9]{8}$/);

  const pdf = await downloadFrom(professor, "Download PDF");
  expect(pdf.name).toBe(`${certificateNumber}_Meera_Krishnan.pdf`);
  const text = await pdfText(pdf.bytes);
  for (const value of ["Meera Krishnan", "Summer Internship", "18 May 2026", "31 July 2026", certificateNumber])
    expect(text).toContain(value);
  await professor.getByRole("link", { name: "View certificate" }).click();
  await professor.waitForURL(/\/certificates\/[a-z0-9]+$/);
  certificateUrl = professor.url();

  await visitor.goto("/verify");
  await visitor.getByLabel("Certificate number").fill(certificateNumber.toLowerCase());
  await visitor.getByRole("button", { name: "Verify" }).click();
  await expect(visitor.getByRole("heading", { name: "Valid certificate" })).toBeVisible();
  await expect(visitor.getByText("Meera Krishnan")).toBeVisible();
  await accessible(visitor);
});

test("Scenarios B and C: bulk generation of 100 rows with Winter Internship", async () => {
  const lines = ["student_name,student_email,programme_name,start_date,end_date"];
  for (let i = 1; i <= 95; i++) lines.push(`Winter Student ${i},,Winter Internship,2026-12-01,2027-01-15`);
  lines.push(
    ",,Winter Internship,2026-12-01,2027-01-15",
    "Bad Date,,Winter Internship,soon,2027-01-15",
    "Bad Range,,Winter Internship,2027-01-15,2026-12-01",
    "Bad Email,nope,Winter Internship,2026-12-01,2027-01-15",
    "Winter Student 1,,Winter Internship,2026-12-01,2027-01-15",
  );

  await professor.goto("/bulk");
  await professor.getByLabel("Template").selectOption({ index: 1 });
  await professor.locator("#file").setInputFiles({ name: "students.csv", mimeType: "text/csv", buffer: Buffer.from(lines.join("\n")) });
  await professor.getByRole("button", { name: "Upload and map columns" }).click();
  await professor.getByRole("button", { name: "Validate rows" }).click();
  await expect(professor.getByRole("button", { name: "Generate 95 certificates" })).toBeVisible();
  await expect(professor.getByRole("cell", { name: "Student name is missing" })).toBeVisible();
  await accessible(professor);
  await professor.getByRole("button", { name: "Generate 95 certificates" }).click();
  await professor.getByRole("button", { name: "Confirm and generate" }).click();
  await expect(professor.getByText("95 successful · 0 failed")).toBeVisible({ timeout: 180_000 });

  const zip = await downloadFrom(professor, "Download ZIP");
  expect(zip.bytes.readUInt16LE(zip.bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) + 10)).toBe(95);
  const report = await downloadFrom(professor, "Results CSV");
  expect(report.bytes.toString("utf8").match(/IEDC-\d{4}-/g)).toHaveLength(95);

  await professor.goto("/certificates?q=Winter+Student+7");
  await professor.locator("tbody a").first().click();
  await professor.waitForURL(/\/certificates\/[a-z0-9]+$/);
  const pdf = await downloadFrom(professor, "Download PDF");
  const text = await pdfText(pdf.bytes);
  for (const value of ["Winter Internship", "01 December 2026", "15 January 2027"]) expect(text).toContain(value);
});

test("Make Certificates: paste names, one button, print all", async () => {
  await professor.goto("/make");
  await professor.getByLabel("Template").selectOption({ index: 1 });
  await professor.getByLabel("Programme (Summer / Winter)").selectOption({ label: "Summer Internship" });
  await professor.getByLabel("Batch name").fill("Summer Intern");
  await professor.getByLabel("Start date").fill("2026-05-18");
  await professor.getByLabel("End date").fill("2026-07-31");
  await professor.getByLabel("Students, one per line").fill("Quick One\nQuick Two");
  await accessible(professor);
  await professor.getByRole("button", { name: "Make 2 certificates" }).click();
  await expect(professor.getByRole("heading", { name: "2 certificates ready" })).toBeVisible({ timeout: 60_000 });
  const href = await professor.getByRole("link", { name: "Print all" }).getAttribute("href");
  const printed = await professor.request.get(href!);
  expect(printed.headers()["content-type"]).toBe("application/pdf");
  const text = await pdfText(await printed.body());
  expect(text).toContain("Quick One");
});

test("Scenario D: revocation keeps history and changes the public result", async () => {
  await admin.goto(certificateUrl);
  await admin.getByRole("button", { name: "Revoke" }).click();
  await admin.getByLabel("Reason").fill("Issued with the wrong dates");
  await admin.getByRole("button", { name: "Review" }).click();
  await admin.getByRole("button", { name: "Revoke certificate" }).click();
  await expect(admin.getByText("Certificate revoked", { exact: true })).toBeVisible();
  await expect(admin.getByText("Issued with the wrong dates", { exact: true })).toBeVisible();
  await expect(admin.getByRole("link", { name: "Download PDF" })).toBeVisible();

  await visitor.goto(`/verify/${certificateNumber}`);
  await expect(visitor.getByRole("heading", { name: "Certificate revoked" })).toBeVisible();
  await expect(visitor.getByText("wrong dates")).toHaveCount(0);

  await admin.goto("/audit-logs?action=CERTIFICATE_REVOKED");
  await expect(admin.getByRole("cell", { name: "CERTIFICATE_REVOKED" })).toBeVisible();
});

test("Scenario E: security boundaries", async () => {
  const id = certificateUrl.split("/").at(-1);
  expect((await visitor.request.get(`/api/certificates/${id}/download`)).status()).toBe(401);
  expect((await visitor.request.post("/api/certificates", { data: {}, headers: { origin: "http://localhost:3101" } })).status()).toBe(401);
  expect((await visitor.request.get("/api/users")).status()).toBe(401);
  await visitor.goto("/dashboard");
  await expect(visitor).toHaveURL(/\/login$/);

  const labs = await (await admin.request.get("/api/labs")).json();
  const otherLab = labs.find((l: { code: string }) => l.code === "SEC").id;
  const preview = await professor.request.post("/api/certificates/preview", {
    headers: { origin: "http://localhost:3101" },
    data: { labId: otherLab, templateId: "x", programmeId: "x", studentName: "Cross Lab", startDate: "2026-01-01", endDate: "2026-02-01" },
  });
  expect(preview.status()).toBe(403);
  expect((await professor.request.get("/api/users")).status()).toBe(403);
  await professor.goto("/professors");
  await expect(professor.getByRole("heading", { name: "Access denied" })).toBeVisible();

  await visitor.goto("/verify/IEDC-2026-ZZZZZZZZ");
  await expect(visitor.getByRole("heading", { name: "Certificate not found" })).toBeVisible();
  const headers = (await visitor.request.get("/login")).headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'self'");
});

test("Layout works on a phone and admin screens are accessible", async () => {
  // Set E2E_SCREENSHOTS=1 to save pictures of the main screens for design review.
  if (process.env.E2E_SCREENSHOTS) {
    await admin.setViewportSize({ width: 1440, height: 900 });
    await admin.goto("/templates");
    await admin.getByRole("link", { name: "Open" }).first().click();
    await admin.waitForURL(/\/templates\/[a-z0-9]+$/);
    await admin.waitForLoadState("networkidle");
    await admin.screenshot({ path: "test-results/shot-editor.png" });
    for (const [name, path] of [
      ["dashboard", "/dashboard"],
      ["issue", "/issue"],
    ]) {
      await admin.goto(path);
      await admin.waitForLoadState("networkidle");
      await admin.screenshot({ path: `test-results/shot-${name}.png`, fullPage: true });
    }
  }
  for (const path of ["/dashboard", "/templates", "/laboratories", "/professors", "/certificates"]) {
    await admin.goto(path);
    await accessible(admin);
  }
  await professor.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/dashboard", "/issue", "/bulk", "/certificates", "/batches"]) {
    await professor.goto(path);
    const overflow = await professor.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await professor.getByRole("button", { name: "Open menu" }).click();
  await professor.getByRole("link", { name: "Overview" }).click();
  await expect(professor).toHaveURL(/\/dashboard$/);
});
