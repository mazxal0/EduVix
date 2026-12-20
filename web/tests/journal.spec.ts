import { test, expect } from "@playwright/test";
import { local } from "../app/studio-model";
test("personal link retains history, notes and balance", async ({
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
    data: {terms:"draft-1", name: "Alexander", email: email(), password, role: "teacher" },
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
    name: "Maria Sokolova",
    duration: 60,
    rate: 120000,
    subject: "Geometry",
    info: { notes: "Personal notes", grade: "11" },
  });
  const { ids } = await send({
    action: "lesson",
    pupil: id,
    starts: local(Date.now(), "Europe/Moscow").slice(0, 10) + "T10:00",
    repeat: 2,
    duration: 60,
    subject: "Geometry",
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
  await page.getByText("Invite", { exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Student record" });
  await expect(sheet.locator(".pupil-next")).toContainText("Geometry");
  await sheet.locator(".pupil-balance").click();
  await expect(sheet.getByText("Finances",{exact:true})).toHaveAttribute("aria-pressed","true");
  await sheet.getByText("Lessons",{exact:true}).click();
  await expect(sheet.getByText("Lesson history")).toBeVisible();
  await sheet.getByText("Overview",{exact:true}).click();
  await sheet.getByText("Create link", { exact: true }).click();
  const field = sheet.getByLabel("Personal student link");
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
  await expect(sheet.getByText("Due 1,000 ₽")).toBeVisible();
  await student.goto(url);
  await expect(student.getByText("Personal invitation")).toBeVisible();
  await expect(student.getByText("Maria Sokolova")).toHaveCount(0);
  await student.getByRole("link", { name: "Register", exact: true }).click();
  await student.getByLabel("Name").fill("Masha");
  await student.getByLabel("Email").fill(email());
  await student.getByLabel("Password").fill(password);
  await student.locator('input[name=terms]').check();
  await student.getByRole("button", { name: "Register", exact: true }).click();
  await expect(
    student.getByText("You are connected to your teacher."),
  ).toBeVisible();
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(sheet.getByText("Account linked · Masha")).toBeVisible();
  const data = await (await page.request.get("/api/teacher/studio")).json();
  expect(data.pupils).toHaveLength(1);
  expect(data.pupils[0]).toMatchObject({
    id,
    name: "Maria Sokolova",
    info: { notes: "Personal notes" },
    account_name: "Masha",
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
test("search and keyboard selection, Escape inside dialog and mouse selection", async ({
  page,
}) => {
  await page.request.post("/api/register", {
    data: {terms:"draft-1",
      role: "teacher",
      name: "Irina",
      email: crypto.randomUUID() + "@example.test",
      password: "example-pass-123",
    },
  });
  for (const [revision, name] of ["Alena", "Oksana", "Nikita"].entries()) {
    await page.request.post("/api/teacher/studio", {
      data: {
        revision,
        key: crypto.randomUUID(),
        action: "pupil",
        name,
        subject: "Biology",
        rate: 120000,
        duration: 60,
      },
    });
  }
  await page.goto("/teacher/students");
  await page.getByLabel("Sort").click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.locator(".options-popup").getByText("By debt").click();
  await expect(page.getByLabel("Sort")).toHaveValue("debt");
  await page.getByLabel("View").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator(".roster.cards")).toBeVisible();
  await page.goto("/teacher/schedule?new=lesson");
  const el = page.getByRole("dialog").getByRole("combobox", { name: "Student" });
  await el.click();
  const search = page.getByLabel("Search options");
  await search.fill("Example");
  await expect(page.getByText("No results")).toBeVisible();
  await search.press("Escape");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await expect(el).toBeFocused();
  await el.click();
  await search.fill("nik");
  await search.press("Enter");
  await expect(page.getByLabel("Price")).toHaveValue("1200");
  await expect(
    page.getByRole("dialog").getByLabel("Subject", { exact: true }),
  ).toHaveValue("Biology");
  await page.setViewportSize({ width: 390, height: 844 });
  await el.click();
  await expect(search).toBeVisible();
  await page.screenshot({
    path: "../work/edu-select.png",
    animations: "disabled",
  });
  await page
    .locator(".options-popup")
    .getByText("Oksana", { exact: true })
    .click();
  await expect(el.locator("option:checked")).toHaveText("Oksana");
  await expect(page.getByRole("listbox")).toHaveCount(0);
});

test("existing student joins after sign-in", async ({
  page,
  browser,
  baseURL,
}) => {
  const student = await browser.newPage({ baseURL });
  const password = "secret-qa-example";
  const email = crypto.randomUUID() + "@example.test";
  const teacher = await page.request.post("/api/register", {
    data: {terms:"draft-1",
      name: "Alexander",
      email: "teacher-" + email,
      password,
      role: "teacher",
    },
  });
  expect(teacher.ok()).toBe(true);
  const u = await (
    await student.request.post("/api/register", {
      data: {terms:"draft-1", name: "Student", email, password, role: "student" },
    })
  ).json();
  await student.request.post("/api/logout", { data: {} });
  const p = await (
    await page.request.post("/api/teacher/studio", {
      data: {
        action: "pupil",
        name: "Already created",
        subject: "Physics",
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
  await student.getByText("Already registered").click();
  await student.getByLabel("Email").fill(email);
  await student.getByLabel("Password").fill(password);
  await student.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(student.getByText("Account linked")).toBeVisible();
  await student.reload();
  await expect(
    student.getByText("You are connected to your teacher."),
  ).toBeVisible();
  const snapshot = await (await page.request.get("/api/teacher/studio")).json();
  expect(snapshot.pupils).toMatchObject([{ id: p.id, account: u.id }]);
  await student.close();
});
