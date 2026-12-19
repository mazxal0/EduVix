import { test, expect } from "@playwright/test";
import { local } from "../app/studio-model";
test("личная ссылка из карточки сохраняет историю, заметки и баланс", async ({
  page,
  browser,
  baseURL,
}) => {
  const student = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  const password = "secret-qa-example";
  const email = () => crypto.randomUUID() + "@example.test";
  const teacher = await page.request.post("/api/register", {
    data: { name: "Александр", email: email(), password, role: "teacher" },
  });
  expect(teacher.ok()).toBe(true);
  let revision = 0;
  const send = async (data: object) => {
    const result = await page.request.post("/api/teacher/studio", {
      data: { revision: revision++, key: crypto.randomUUID(), ...data },
    });
    expect(result.status(), await result.text()).toBe(200);
    return result.json();
  };
  const { id } = await send({
    action: "pupil",
    name: "Мария Соколова",
    duration: 60,
    rate: 120000,
    subject: "Геометрия",
    info: { notes: "Персональные заметки", grade: "11" },
  });
  const { ids } = await send({
    action: "lesson",
    pupil: id,
    starts: local(Date.now(), "Europe/Moscow").slice(0, 10) + "T10:00",
    repeat: 2,
    duration: 60,
    subject: "Геометрия",
    price: 120000,
  });
  await send({ action: "finish", id: ids[0] });
  await send({
    action: "payment",
    pupil: id,
    amount: 20000,
    method: "cash",
    kind: "payment",
  });
  await page.goto("/teacher/students");
  await page.getByText("Пригласить", { exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Карточка ученика" });
  await sheet.getByText("Создать ссылку", { exact: true }).click();
  const field = sheet.getByLabel("Личная ссылка ученика");
  await expect(field).toBeVisible();
  const url = await field.inputValue();
  await page.setViewportSize({ width: 375, height: 844 });
  await page.screenshot({
    path: "../work/edu-invite.png",
    animations: "disabled",
    mask: [field],
  });
  await expect
    .poll(() => sheet.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 890 });
  await expect(sheet.getByText("Долг 1 000 ₽")).toBeVisible();
  await student.goto(url);
  await expect(student.getByText("Личное приглашение")).toBeVisible();
  await expect(student.getByText("Мария Соколова")).toHaveCount(0);
  await student.getByText("Зарегистрироваться").click();
  await student.getByLabel("Имя").fill("Маша");
  await student.getByLabel("Электронная почта").fill(email());
  await student.getByLabel("Пароль").fill(password);
  await student.getByRole("button", { name: "Зарегистрироваться" }).click();
  await expect(
    student.getByText("Вы прикреплены к преподавателю."),
  ).toBeVisible();
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(sheet.getByText("Кабинет подключён · Маша")).toBeVisible();
  const data = await (await page.request.get("/api/teacher/studio")).json();
  expect(data.pupils).toHaveLength(1);
  expect(data.pupils[0]).toMatchObject({
    id,
    name: "Мария Соколова",
    info: { notes: "Персональные заметки" },
    account_name: "Маша",
  });
  expect(data.ledger).toHaveLength(2);
  expect(data.lessons).toHaveLength(2);
  expect(data.ledger.every((e: { pupil: number }) => e.pupil === id)).toBe(
    true,
  );
  await page.screenshot({
    path: "../work/edu-bound.png",
    animations: "disabled",
  });
  await student.close();
});
test("списки с поиском, клавиатурой, Escape внутри формы, выбор мышью", async ({
  page,
}) => {
  await page.request.post("/api/register", {
    data: {
      role: "teacher",
      name: "Ирина",
      email: crypto.randomUUID() + "@example.test",
      password: "example-pass-123",
    },
  });
  for (const [revision, name] of ["Алёна", "Оксана", "Никита"].entries()) {
    await page.request.post("/api/teacher/studio", {
      data: {
        revision,
        key: crypto.randomUUID(),
        action: "pupil",
        name,
        subject: "Биология",
        rate: 120000,
        duration: 60,
      },
    });
  }
  await page.goto("/teacher/students");
  await page.getByLabel("Порядок").click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.locator(".options-popup").getByText("По долгу").click();
  await expect(page.getByLabel("Порядок")).toHaveValue("debt");
  await page.getByLabel("Вид").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator(".roster.cards")).toBeVisible();
  await page.goto("/teacher/schedule?new=lesson");
  const el = page.getByRole("dialog").getByRole("combobox", { name: "Ученик" });
  await el.click();
  const search = page.getByLabel("Поиск по списку");
  await search.fill("Пример");
  await expect(page.getByText("Ничего не найдено")).toBeVisible();
  await search.press("Escape");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await expect(el).toBeFocused();
  await el.click();
  await search.fill("ник");
  await search.press("Enter");
  await expect(page.getByLabel("Стоимость")).toHaveValue("1200");
  await expect(
    page.getByRole("dialog").getByLabel("Предмет", { exact: true }),
  ).toHaveValue("Биология");
  await page.setViewportSize({ width: 390, height: 844 });
  await el.click();
  await expect(search).toBeVisible();
  await page.screenshot({
    path: "../work/edu-select.png",
    animations: "disabled",
  });
  await page
    .locator(".options-popup")
    .getByText("Оксана", { exact: true })
    .click();
  await expect(el.locator("option:checked")).toHaveText("Оксана");
  await expect(page.getByRole("listbox")).toHaveCount(0);
});

test("для уже зарегистрированного ученика вход по ссылке продолжает привязку", async ({
  page,
  browser,
  baseURL,
}) => {
  const student = await browser.newPage({ baseURL });
  const password = "secret-qa-example";
  const email = crypto.randomUUID() + "@example.test";
  const teacher = await page.request.post("/api/register", {
    data: {
      name: "Александр",
      email: "teacher-" + email,
      password,
      role: "teacher",
    },
  });
  expect(teacher.ok()).toBe(true);
  const u = await (
    await student.request.post("/api/register", {
      data: { name: "Ученик", email, password, role: "student" },
    })
  ).json();
  await student.request.post("/api/logout", { data: {} });
  const p = await (
    await page.request.post("/api/teacher/studio", {
      data: {
        action: "pupil",
        name: "Уже создан",
        subject: "Физика",
        rate: 140000,
        duration: 60,
        revision: 0,
        key: crypto.randomUUID(),
      },
    })
  ).json();
  const { token } = await (
    await page.request.post("/api/teacher/pupils/" + p.id + "/invite", {
      data: {},
    })
  ).json();
  await student.goto("/join/" + token);
  await student.getByText("Уже есть аккаунт").click();
  await student.getByLabel("Электронная почта").fill(email);
  await student.getByLabel("Пароль").fill(password);
  await student.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(student.getByText("Кабинет подключён")).toBeVisible();
  await student.reload();
  await expect(
    student.getByText("Вы прикреплены к преподавателю."),
  ).toBeVisible();
  const snapshot = await (await page.request.get("/api/teacher/studio")).json();
  expect(snapshot.pupils).toMatchObject([{ id: p.id, account: u.id }]);
  await student.close();
});
