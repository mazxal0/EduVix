import { test, expect } from "@playwright/test";
test("profile export and irreversible account closure", async ({
  page,
  request,
}) => {
  const r = page.request,
    data = {
      name: "Anna",
      password: "example-password",
      email: crypto.randomUUID() + "@example.test",
      terms: "draft-1",
      role: "teacher",
    };
  expect((await r.post("/api/register", { data })).status()).toBe(201);
  await request.post("/api/login", { data });
  const slug = "test-" + crypto.randomUUID().slice(0, 8);
  const publish = () =>
    r.put("/api/teacher/page", {
      data: {
        slug,
        published: true,
        publication: "draft-1",
        profile: { name: "Anna", subject: "Math", bio: "Classes" },
      },
    });
  expect((await publish()).ok()).toBeTruthy();
  const exported = await (await r.get("/api/privacy")).json();
  expect(exported.account.email).toBe(data.email);
  expect(JSON.stringify(exported)).not.toMatch(/password|secret|token|hash/);
  await page.goto("/teacher/profile");
  await page.locator("#privacy summary").click();
  await page
    .getByRole("button", { name: "Withdraw publication consent" })
    .click();
  await expect(
    page.getByRole("button", { name: "Withdraw publication consent" }),
  ).toHaveCount(0);
  expect((await r.get("/api/tutors/" + slug)).status()).toBe(404);
  await publish();
  expect(
    (
      await r.delete("/api/account", {
        data: { password: "wrong", confirm: true },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await r.delete("/api/account", {
        data: { password: data.password, confirm: true },
      })
    ).status(),
  ).toBe(204);
  expect((await request.get("/api/me")).status()).toBe(401);
  expect((await request.post("/api/login", { data })).status()).toBe(401);
  expect((await request.get("/api/tutors/" + slug)).status()).toBe(404);
  expect((await r.post("/api/register", { data })).status()).toBe(201);
});
