import { test, expect } from "@playwright/test";
import plans from "../plans.json" with { type: "json" };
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
