import { test, expect } from "@playwright/test";
test("user can inspect and revoke only their other session", async ({
  page,
  request,
  browser,
}) => {
  const data = {
    name: "Anna",
    email: crypto.randomUUID() + "@example.test",
    terms: "draft-1",
    password: "example-password",
    role: "student",
  };
  const r = page.request;
  expect((await r.post("/api/register", { data })).status()).toBe(201);
  const context = await browser.newContext();
  try {
    await context.request.post("/api/register", {
      data: { ...data, email: crypto.randomUUID() + "@example.test" },
    });
    await request.post("/api/login", { data });
    const log = await (await r.get("/api/security")).json();
    expect(log.sessions).toHaveLength(2);
    expect(log.sessions[0].current).toBe(true);
    expect(log.events[0].event).toBe("login");
    expect(JSON.stringify(log)).not.toContain("token");
    for (const [client, id] of [
      [context.request, log.sessions[1].id],
      [r, log.sessions[0].id],
    ] as const) {
      expect(
        (await client.delete("/api/sessions/" + id, { data: {} })).status(),
      ).toBe(404);
    }
    await page.goto("/student/profile");
  await page.locator("#sessions > summary").click();
    await page
      .getByRole("button", { name: "Close session", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Close session", exact: true }),
    ).toHaveCount(0);
    expect((await request.get("/api/me")).status()).toBe(401);
    expect((await r.get("/api/me")).status()).toBe(200);
  } finally {
    await context.close();
  }
});
