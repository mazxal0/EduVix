import { test, expect } from "@playwright/test";
test("single-use links, verification email and session revocation", async ({
  page,
  request,
}) => {
  const host = process.env.E2E_MAIL;
  test.skip(!host, "Requires isolated Mailpit");
  const email = crypto.randomUUID() + "@example.test",
    password = "mail-test-12345";
  await page.request.post("/api/register", {
    data: {terms:"draft-1", email, password, name: "Irina", role: "teacher" },
  });
  async function link(kind: string) {
    let hash = "";
    await expect
      .poll(async () => {
        const resp = await request.get(
          host + "/api/v1/search?query=" + encodeURIComponent("to:" + email),
        );
        const { messages } = await resp.json();
        for (const m of messages) {
          const body = await (
            await request.get(host + "/api/v1/message/" + m.ID)
          ).json();
          hash =
            body.Text.match(new RegExp("#" + kind + "=[a-f0-9]{64}"))?.[0] ??
            "";
          if (hash) return true;
        }
        return false;
      })
      .toBe(true);
    return hash;
  }
  await page.goto("/teacher/profile");
  await page.getByText("Verify email").click();
  const verify = await link("verify");
  await page.goto("/login" + verify);
  await page.getByText("Verify address").click();
  await expect(page.getByText("Email verified.")).toBeVisible();
  expect((await (await page.request.get("/api/me")).json()).verified).toBe(
    true,
  );
  expect(
    (
      await page.request.post("/api/redeem", {
        data: { kind: "verify", token: verify.split("=")[1] },
      })
    ).status(),
  ).toBe(400);
  await page.goto("/login");
  await page.getByText("Forgot password?").click();
  await page.getByLabel("Your email").fill(email);
  await page.getByText("Request link").click();
  const reset = await link("reset");
  await page.goto("/login" + reset);
  await page.reload();
  await page.getByLabel("New password").fill(password + "new");
  await page.getByText("Update password").click();
  await expect(page.getByText(/Password updated/)).toBeVisible();
  expect((await page.request.get("/api/me")).status()).toBe(401);
  expect(
    (
      await page.request.post("/api/login", { data: { email, password } })
    ).status(),
  ).toBe(401);
  expect(
    (
      await page.request.post("/api/login", {
        data: { email, password: password + "new" },
      })
    ).status(),
  ).toBe(200);
});
