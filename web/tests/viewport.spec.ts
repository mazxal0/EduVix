import { test, expect } from "@playwright/test";
import { local } from "../app/studio-model";
test("layouts EduVix and navigation", async ({ page }) => {
  test.setTimeout(110000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const id = crypto.randomUUID();
  const response = await page.request.post("/api/register", {
    data: {terms:"draft-1",
      name: "Anna Smirnova",
      password: "layout-check-123",
      role: "teacher",
      email: id + "@example.test",
    },
  });
  expect(response.status()).toBe(201);
  let revision = 0;
  const call = async (body: object) => {
    const result = await page.request.post("/api/teacher/studio", {
      data: { ...body, revision: revision++, key: crypto.randomUUID() },
    });
    expect(result.status(), await result.text()).toBe(200);
    return result.json();
  };
  await call({
    action: "onboard",
    duration: 60,
    rate: 150000,
    subject: "Mathematics",
    dayStart: 8,
    dayEnd: 21,
    step: 30,
    zone: "Europe/Moscow",
  });
  const day = local(Date.now(), "Europe/Moscow").slice(0, 10);
  for (const [i, name] of [
    "Kira Orlova",
    "Mark Alekseev",
    "Ivan Chumakov",
    "Julia Mironova",
  ].entries()) {
    const subject = i % 2 ? "Computer science" : "Mathematics",
      rate = 150000 + i * 10000;
    const { id: pupil } = await call({
      action: "pupil",
      name,
      rate,
      subject,
      duration: 60,
      info: { color: ["#5757ce", "#168569", "#b4485d", "#5075d6"][i] },
    });
    const { ids } = await call({
      action: "lesson",
      pupil,
      subject,
      price: rate,
      duration: 60,
      repeat: 3,
      starts: day + "T" + (11 + 2 * i) + ":00",
      info: { topic: ["Sequences", "Graphs", "Plane geometry", "Recursion"][i] },
    });
    if (i < 2)
      await call({
        action: "finish",
        id: ids[0],
        paid: i === 0,
        method: "sbp",
      });
  }
  for (const width of [1440, 375, 390, 430, 768, 1024, 1280, 1920, 2560]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 980 });
    for (const path of [
      "/",
      "/teacher",
      "/teacher/schedule",
      "/teacher/finance",
      "/teacher/students",
      "/teacher/settings",
    ]) {
      await page.goto(path);
      await expect(
        page.locator(path === "/" ? ".pitch" : ".studio .heading"),
      ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect.soft(overflow, path + " @" + width).toBeLessThanOrEqual(width);
      if ([1440, 390, 768].includes(width))
        await page.screenshot({
          animations: "disabled",
          path:
            "../work/edu-" +
            (path.split("/").pop() || "landing") +
            "-" +
            width +
            ".png",
        });
    }
  }
  await page.goto("/teacher");
  const days=page.locator(".week-strip button");
  await expect(days).toHaveCount(7);
  await days.nth(1).click();
  await expect(days.nth(1)).toHaveAttribute("aria-pressed","true");
  await page.locator(".day-home .heading button").click();
  await expect(page.getByLabel("Date and time")).toHaveValue(/^\d{4}-\d\d-\d\dT10:00/);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await expect(page.locator(".palette")).toBeVisible();
  await page.getByLabel("Quick search").fill("Kira");
  await expect(page.getByRole("link",{name:"Kira Orlova"})).toBeVisible();
  await page.getByLabel("Quick search").press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Student record" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/teacher/profile");
  await page.locator('select[name="theme"]').selectOption("dark");
  await page.getByText("Save", { exact: true }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 890 });
  await page.goto("/teacher");
  await expect(page.locator(".stats")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({
    animations: "disabled",
    path: "../work/edu-dark.png",
  });
  expect(errors).toEqual([]);
});
