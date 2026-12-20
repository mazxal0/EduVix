import { test, expect } from "@playwright/test";

test("private tutor page, publication, ownership and withdrawal", async ({
  page,
  browser,
  baseURL,
}) => {
  const visitor = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  const user = () => ({terms:'draft-1',
    role: "teacher",
    email: crypto.randomUUID() + "@example.test",
    name: "Private teacher",
    password: "example-password",
  });
  const slug = "alex-" + crypto.randomUUID().slice(0, 8);
  const path = "/api/tutors/" + slug;
  const profile = {
    name: "Alex Morgan",
    subject: "Mathematics",
    bio: "We work through past papers together.",
    offer: "Online · 60 minutes · 1,500 ₽",
    telegram: "alexmaths",
  };
  try {
    expect(
      (await page.request.post("/api/register", { data: user() })).ok(),
    ).toBe(true);
    await page.goto("/teacher/settings");
    await page.getByText("Create tutor page", { exact: true }).click();
    await page.getByLabel("Permanent address").fill(slug);
    await page.getByLabel("Public name").fill(profile.name);
    await page.getByLabel("Teaching subject").fill(profile.subject);
    await page.getByLabel("Introduction").fill(profile.bio);
    await page.getByLabel("Lesson details").fill(profile.offer);
    await page
      .getByLabel("Public Telegram username")
      .fill("@" + profile.telegram);
    await page.getByText("Save draft", { exact: true }).click();
    await expect(page.getByText("Draft saved")).toBeVisible();
    expect((await visitor.request.get(path)).status()).toBe(404);
    page.once("dialog", (d) => d.accept());
    await page.locator('input[name=publication]').check();
  await page.getByText("Publish page", { exact: true }).click();
    await expect(page.getByText("Page published")).toBeVisible();
    expect(await (await visitor.request.get(path)).json()).toEqual(profile);
    await visitor.goto("/t/" + slug);
    await expect(
      visitor.getByRole("heading", { name: profile.name }),
    ).toBeVisible();
    await expect(visitor.getByText("Private teacher")).toHaveCount(0);
    await expect(
      visitor.getByText("Message on Telegram", { exact: false }),
    ).toHaveAttribute("href", "https://t.me/alexmaths");
    expect(
      await visitor.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await visitor.screenshot({ path: "../work/edu-tutor.png", fullPage: true });
    await visitor.request.post("/api/register", { data: user() });
    const save = (telegram: string) =>
      visitor.request.put("/api/teacher/page", {
        data: {publication:"draft-1", slug, published: true, profile: { ...profile, telegram } },
      });
    expect((await save("javascript:alert(1)")).status()).toBe(400);
    expect((await save("anothername")).status()).toBe(409);
    await visitor.request.delete("/api/teacher/page", { data: {} });
    expect((await visitor.request.get(path)).status()).toBe(200);
    await page.getByText("Unpublish", { exact: true }).click();
    await expect(page.getByText("Page hidden")).toBeVisible();
    expect((await visitor.request.get(path)).status()).toBe(404);
    await visitor.reload();
    await expect(visitor.getByText(profile.bio)).toHaveCount(0);
  } finally {
    await visitor.close();
  }
});
