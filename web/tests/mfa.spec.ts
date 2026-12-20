import { test, expect } from "@playwright/test";
import { createHmac } from "node:crypto";
// Independent TOTP implementation for a fresh test account.
function currentCode(secret: string) {
  const bits = [...secret]
    .map((ch) =>
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
        .indexOf(ch)
        .toString(2)
        .padStart(5, "0"),
    )
    .join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((x) => parseInt(x, 2)));
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(step).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1000000).padStart(
    6,
    "0",
  );
}
test("authenticator setup, replay protection, recovery and removal", async ({
  page,
  request,
}) => {
  test.setTimeout(45000);
  const email = crypto.randomUUID() + "@example.test",
    password = "factor-test-password",
    r = page.request;
  expect(
    (
      await r.post("/api/register", {
        data: {
          name: "MFA Test",
          terms: "draft-1",
          email,
          password,
          role: "student",
        },
      })
    ).status(),
  ).toBe(201);
  await request.post("/api/login", { data: { email, password } });
  await page.goto("/student/profile");
  await page.locator("#factor summary").click();
  await page.getByLabel("Current password").fill(password);
  const response = page.waitForResponse((r) => r.url().endsWith("/mfa/setup"));
  await page.getByRole("button", { name: "Set up authenticator" }).click();
  const { secret } = await (await response).json();
  await expect(page.getByAltText("TOTP QR")).toBeVisible();
  const code = currentCode(secret);
  await page.getByLabel("Six-digit code").fill(code);
  const activation = page.waitForResponse((r) =>
    r.url().endsWith("/mfa/enable"),
  );
  await page.getByRole("button", { name: "Enable protection" }).click();
  const { codes } = await (await activation).json();
  expect(new Set(codes).size).toBe(8);
  await expect(page.getByText("I saved the codes")).toBeVisible();
  expect((await request.get("/api/me")).status()).toBe(401);
  expect(
    (
      await request.post("/api/login", { data: { email, password, code } })
    ).status(),
  ).toBe(401);
  await r.post("/api/logout", { data: {} });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Authenticator or recovery code").fill(codes[0]);
  expect((await r.get("/api/me")).status()).toBe(401);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/student");
  expect(
    (
      await request.post("/api/login", {
        data: { email, password, code: codes[0] },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await r.post("/api/mfa/disable", { data: { password, code: codes[1] } })
    ).ok(),
  ).toBeTruthy();
  expect(
    (await request.post("/api/login", { data: { email, password } })).status(),
  ).toBe(200);
});
