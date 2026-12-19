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
    data: { email: email(), name: "Анна Смирнова", password, role: "teacher" },
  });
  expect(r.status(), await r.text()).toBe(201);
  return (await r.json()).id;
}
test("копейки без дробной арифметики", () => {
  expect(cents("123,45")).toBe(12345);
  expect(cents("0.01")).toBe(1);
  expect(() => cents("0.001")).toThrow();
});
test("регистрация, серия, перенос, проведение, частичная оплата, аванс, долг", async ({
  page,
}) => {
  await page.goto("/login?register=1");
  await page.getByLabel("Имя").fill("Анна Смирнова");
  await page.getByLabel("Электронная почта").fill(email());
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  const sheet = page.locator("dialog[open]");
  const click = async (name: string) =>
    sheet.getByRole("button", { name, exact: true }).click();
  await sheet.getByLabel("Предметы").fill("Математика");
  await sheet.getByLabel("Тариф за занятие").fill("1500");
  await click("Продолжить к ученику");
  await sheet.getByLabel("Имя и фамилия").fill("Кира Орлова");
  await click("Сохранить ученика");
  await click("Добавить занятие");
  await expect(sheet.getByLabel("Стоимость")).toHaveValue("1500");
  await sheet.getByLabel("Дата и время").fill(day() + "T13:00");
  await sheet.getByLabel("Повторять").selectOption("4");
  await click("Сохранить занятие");
  await expect(sheet).toHaveCount(0);
  await page.goto("/teacher/lessons");
  await expect(page.locator(".lesson-core")).toHaveCount(4);
  await page.locator(".lesson-core").first().click();
  await sheet.getByLabel("Дата и время").fill(day() + "T12:00");
  await click("Сохранить занятие");
  await expect(sheet).toHaveCount(0);
  await expect(page.locator(".lesson-core").first()).toContainText("12:00");
  await expect(page.locator(".lesson-core").nth(1)).toContainText("13:00");
  const finish = async (i: number) => {
    await page.locator(".lesson-core").nth(i).click();
    await click("Завершить занятие");
    await click("Провести занятие");
    await expect(sheet).toHaveCount(0);
  };
  await finish(0);
  await page.goto("/teacher/finance");
  for (const v of ["Долг 500 ₽", "Аванс 500 ₽"]) {
    await page.getByRole("button", { name: "Записать оплату" }).click();
    await sheet
      .getByRole("combobox", { name: "Ученик", exact: true })
      .selectOption({ label: "Кира Орлова" });
    await sheet.getByLabel("Сумма").fill("1000");
    await click("Записать операцию");
    await expect(sheet).toHaveCount(0);
    await expect(page.getByText(v, { exact: true })).toBeVisible();
  }
  await page.goto("/teacher/lessons");
  await finish(1);
  await page.goto("/teacher/finance");
  await expect(page.getByText("Долг 1 000 ₽", { exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByText("Отчёт CSV").click();
  expect((await download).suggestedFilename()).toBe("finance.csv");
});
test("изоляция, повторы, конфликты, возврат, отмена, смена тарифа и ручное продление", async ({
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
    name: "Ученик",
    rate: 150000,
    subject: "Алгебра",
    duration: 60,
  };
  const { id } = await post(p);
  const lesson = {
    action: "lesson",
    pupil: id,
    price: 150000,
    subject: "Алгебра",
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
    note: "Тест",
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

test("календарь на телефоне и перетаскивание на ПК", async ({ page }) => {
  await register(page);
  const p = await page.request.post(path, {
    data: {
      action: "pupil",
      name: "Олег",
      duration: 60,
      subject: "Геометрия",
      rate: 200000,
      revision: 0,
      key: crypto.randomUUID(),
    },
  });
  expect(p.ok()).toBe(true);
  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/teacher/schedule");
  await page
    .getByRole("button", { name: "Добавить " + day() + " 10:00" })
    .click();
  const sheet = page.locator("dialog[open]");
  await sheet
    .getByRole("combobox", { name: "Ученик", exact: true })
    .selectOption({ label: "Олег" });
  await expect(sheet.getByLabel("Стоимость")).toHaveValue("2000");
  await sheet.getByRole("button", { name: "Сохранить занятие" }).click();
  await expect(sheet).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const block = page.locator("button.block");
  await expect(block).toContainText("10:00");
  await block.dragTo(
    page.getByRole("button", { name: "Добавить " + day() + " 14:00" }),
  );
  await expect(block).toContainText("14:00");
  await page.getByRole("button", { name: "Отменить перенос" }).click();
  await expect(block).toContainText("10:00");
  await block
    .locator("i")
    .dragTo(page.getByRole("button", { name: "Добавить " + day() + " 11:30" }));
  await expect(block).toContainText("12:00");
});
