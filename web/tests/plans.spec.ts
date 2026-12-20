import { test, expect } from "@playwright/test";
import plans from "../plans.json" with { type: "json" };
test("sandbox endpoints closed by default", async ({ page }) => {
  const r = page.request;
  const created = await r.post("/api/register", {
    data: {
      terms: "draft-1",
      email: crypto.randomUUID() + "@example.test",
      name: "Anna",
      password: "sample-test-123",
      role: "teacher",
    },
  });
  expect(created.status()).toBe(201);
  expect(await (await r.get("/api/sandbox/orders")).json()).toEqual({
    enabled: false,
  });
  expect((await r.post("/api/sandbox/orders", { data: {} })).status()).toBe(
    404,
  );
  expect((await r.post("/api/sandbox/yookassa", { data: {} })).status()).toBe(
    404,
  );
});
test("price preview uses catalog periods and storage", async ({ page }) => {
  await page.goto("/#plans");
  const grid = page.locator("#plans");
  await grid.getByRole("button", { name: "Year", exact: true }).click();
  for (const p of plans) {
    const card = grid.locator("article").filter({ hasText: p.name });
    await expect(card).toContainText(p.storageMiB + " MiB");
    expect((await card.locator("strong").innerText()).replace(/\D/g, "")).toBe(
      String(p.year),
    );
  }
});
