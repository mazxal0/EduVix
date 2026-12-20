import { test, expect } from "@playwright/test";
import { documents, edition } from "../app/legal/documents";
test("Russian legal drafts remain readable in both locales", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const [key, [title]] of Object.entries(documents)) {
    const r = await page.goto("/legal/" + key);
    expect(r?.ok()).toBeTruthy();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
  }
  await page.goto("/login?register=1");
  await expect(page.locator("input[name=terms]")).not.toBeChecked();
});
test("all document numbers stay on one baseline", async ({ page }) => {
  await page.goto("/legal/terms");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const result = await page.locator("aside nav small").evaluateAll((nodes) =>
      nodes.map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return {
          lines: range.getClientRects().length,
          left: el.getBoundingClientRect().left,
        };
      }),
    );
    expect(result).toHaveLength(9);
    expect(
      result.every((n) => n.lines === 1 && n.left === result[0].left),
    ).toBeTruthy();
  }
});
test("document versions checked by API", async ({ request }) => {
  const data = {
    name: "Anna",
    email: crypto.randomUUID() + "@example.test",
    password: "example-password",
    role: "teacher",
  };
  for (const terms of [undefined, "obsolete"]) {
    expect(
      (
        await request.post("/api/register", { data: { ...data, terms } })
      ).status(),
    ).toBe(400);
  }
  expect(
    (
      await request.post("/api/register", { data: { ...data, terms: edition } })
    ).status(),
  ).toBe(201);
  const slug = "alex-" + crypto.randomUUID().slice(0, 8);
  const profile = { name: "Anna", subject: "Math", bio: "Classes" };
  expect(
    (
      await request.put("/api/teacher/page", {
        data: { slug, profile, published: true },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.put("/api/teacher/page", {
        data: { slug, profile, published: false },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post("/api/tutors/" + slug + "/trials/1", {
        data: { name: "Anna", email: data.email },
      })
    ).status(),
  ).toBe(400);
});
