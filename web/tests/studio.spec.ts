import { test, expect, type Page } from "@playwright/test";
import { balance, cents, local, shift, type Studio } from "../app/studio-model";
const password = "eduvix-testing-123";
const email = () => crypto.randomUUID() + "@example.test";
const path = "/api/teacher/studio";
const day = () => local(Date.now(), "Europe/Moscow").slice(0, 10);
async function state(page: Page): Promise<Studio> {
  const res = await page.request.get(path);
  expect(res.ok(), await res.text()).toBeTruthy();
  return res.json();
}
async function register(page: Page) {
  const r = await page.request.post("/api/register", {
    data: {terms:"draft-1", email: email(), name: "Anna Smirnova", password, role: "teacher" },
  });
  expect(r.status(), await r.text()).toBe(201);
  return (await r.json()).id;
}
test("integer kopeck arithmetic", () => {
  expect(cents("123,45")).toBe(12345);
  expect(cents("0.01")).toBe(1);
  expect(() => cents("0.001")).toThrow();
});
test("registration, series, rescheduling, payment, credit and debt", async ({
  page,
}) => {
  await page.goto("/login?register=1");
  await page.getByLabel("Name").fill("Anna Smirnova");
  await page.getByLabel("Email").fill(email());
  await page.getByLabel("Password").fill(password);
  await page.locator('input[name=terms]').check();
  await page.getByRole("button", { name: "Register", exact: true }).click();
  const sheet = page.locator("dialog[open]");
  const click = async (name: string) =>
    sheet.getByRole("button", { name, exact: true }).click();
  await sheet.getByLabel("Subjects").fill("Mathematics");
  await sheet.getByLabel("Rate per lesson").fill("1500");
  await click("Continue to student");
  await sheet.getByLabel("Full name").fill("Kira Orlova");
  await click("Save student");
  await click("Add lesson");
  await expect(sheet.getByLabel("Price")).toHaveValue("1500");
  await sheet.getByLabel("Date and time").fill(day() + "T13:00");
  await sheet.getByLabel("Repeat").selectOption("4");
  await click("Save lesson");
  await expect(sheet).toHaveCount(0);
  await page.goto("/teacher/lessons");
  await expect(page.locator(".lesson-core")).toHaveCount(4);
  await page.locator(".lesson-core").first().click();
  await sheet.getByLabel("Date and time").fill(day() + "T12:00");
  await click("Save lesson");
  await expect(sheet).toHaveCount(0);
  await expect(page.locator(".lesson-core").first()).toContainText("12:00");
  await expect(page.locator(".lesson-core").nth(1)).toContainText("13:00");
  const finish = async (i: number) => {
    await page.locator(".lesson-core").nth(i).click();
    await click("Finish lesson");
    await click("Complete lesson");
    await expect(sheet).toHaveCount(0);
  };
  await finish(0);
  await page.goto("/teacher/finance");
  for (const v of ["Due 500 ₽", "Credit 500 ₽"]) {
    await page.getByRole("button", { name: "Record payment" }).click();
    await sheet
      .getByRole("combobox", { name: "Student", exact: true })
      .selectOption({ label: "Kira Orlova" });
    await sheet.getByLabel("Amount").fill("1000");
    await click("Record transaction");
    await expect(sheet).toHaveCount(0);
    await expect(page.getByText(v, { exact: true })).toBeVisible();
  }
  await page.goto("/teacher/lessons");
  await finish(1);
  await page.goto("/teacher/finance");
  await expect(page.getByText("Due 1,000 ₽", { exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByText("Report CSV").click();
  expect((await download).suggestedFilename()).toBe("finance.csv");
});
test("isolation, retries, conflicts, refund, rates and renewal", async ({
  page,
  browser,
}) => {
  const owner = await register(page);
  let revision = 0;
  const post = async (v: object, status = 200) => {
    const r = await page.request.post(path, {
      data: { key: crypto.randomUUID(), revision, ...v },
    });
    expect(r.status(), await r.text()).toBe(status);
    if (status === 200) revision++;
    return r.json();
  };
  const p = {
    action: "pupil",
    name: "Student",
    rate: 150000,
    subject: "Algebra",
    duration: 60,
  };
  const { id } = await post(p);
  const lesson = {
    action: "lesson",
    pupil: id,
    price: 150000,
    subject: "Algebra",
    duration: 60,
    starts: shift(day(), 1) + "T10:00",
    repeat: 4,
  };
  const { ids } = await post(lesson);
  await post(lesson, 409);
  await post({
    ...lesson,
    id: ids[1],
    starts: shift(day(), 8) + "T11:00",
    scope: "future",
  });
  const times = (await state(page)).lessons.map((l) =>
    local(l.starts, "Europe/Moscow").slice(11),
  );
  expect(times).toEqual(["10:00", "11:00", "11:00", "11:00"]);
  await post({
    action: "cancel",
    id: ids[2],
    state: "cancelled",
    scope: "one",
  });
  await post({ action: "finish", id: ids[2] }, 400);
  const req = {
    key: crypto.randomUUID(),
    revision,
    action: "finish",
    id: ids[0],
    paid: true,
    method: "cash",
  };
  const r = await Promise.all(
    [1, 2].map(() => page.request.post(path, { data: req })),
  );
  for (const v of r) expect(v.status(), await v.text()).toBe(200);
  revision++;
  await post({ action: "finish", id: ids[0] }, 409);
  await post({ ...p, id, rate: 200000, future: true });
  const refund = {
    action: "payment",
    pupil: id,
    amount: 50000,
    method: "card",
    kind: "refund",
    key: crypto.randomUUID(),
  };
  await post(refund);
  await post({ ...refund, key: crypto.randomUUID(), amount: 100001 }, 400);
  const d = await state(page);
  expect(d.ledger).toHaveLength(3);
  expect(balance(d.ledger, id)).toBe(-50000);
  expect(d.lessons.map((l) => l.price)).toEqual([
    150000, 200000, 150000, 200000,
  ]);
  const context = await browser.newContext(),
    other = await context.newPage();
  await register(other);
  expect((await state(other)).pupils).toHaveLength(0);
  for (const x of [
    { ...p, id },
    { action: "finish", id: ids[1] },
    { ...lesson },
    { ...refund, kind: "payment" },
  ]) {
    expect(
      (
        await other.request.post(path, {
          data: { revision: 0, key: crypto.randomUUID(), ...x },
        })
      ).status(),
    ).toBe(404);
  }
  const activation = {
    action: "activate",
    owner,
    revision,
    months: 1,
    note: "Test",
    key: crypto.randomUUID(),
    plan: "Standard",
  };
  expect(
    (
      await page.request.post("/api/admin/subscription", { data: activation })
    ).status(),
  ).toBe(403);
  if (process.env.E2E_ADMIN_PASSWORD) {
    const login = await other.request.post("/api/login", {
      data: {
        email: "admin@example.test",
        password: process.env.E2E_ADMIN_PASSWORD,
      },
    });
    expect(login.status()).toBe(200);
    for (let i = 0; i < 2; i++) {
      const response = await other.request.post("/api/admin/subscription", {
        data: activation,
      });
      expect(response.status(), await response.text()).toBe(200);
    }
    expect((await state(page)).settings.plan).toBe("Standard");
  }
  await context.close();
});

test("mobile calendar and desktop drag", async ({ page }) => {
  await register(page);
  const p = await page.request.post(path, {
    data: {
      action: "pupil",
      name: "Oleg",
      duration: 60,
      subject: "Geometry",
      rate: 200000,
      revision: 0,
      key: crypto.randomUUID(),
    },
  });
  expect(p.ok()).toBe(true);
  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/teacher/schedule");
  await page
    .getByRole("button", { name: "Add " + day() + " 10:00" })
    .click();
  const sheet = page.locator("dialog[open]");
  await sheet
    .getByRole("combobox", { name: "Student", exact: true })
    .selectOption({ label: "Oleg" });
  await expect(sheet.getByLabel("Price")).toHaveValue("2000");
  await sheet.getByRole("button", { name: "Save lesson" }).click();
  await expect(sheet).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const block = page.locator("button.block");
  await expect(block).toContainText("10:00");
  await block.dragTo(
    page.getByRole("button", { name: "Add " + day() + " 14:00" }),
  );
  await expect(block).toContainText("14:00");
  await page.getByRole("button", { name: "Undo move" }).click();
  await expect(block).toContainText("10:00");
  await block
    .locator("i")
    .dragTo(page.getByRole("button", { name: "Add " + day() + " 11:30" }));
  await expect(block).toContainText("12:00");
});
