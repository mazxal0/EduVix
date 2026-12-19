import { test, expect } from "@playwright/test";
test("одноразовые ссылки, подтверждение email и отзыв сессии", async ({
  page,
  request,
}) => {
  const host = process.env.E2E_MAIL;
  test.skip(!host, "Нужен изолированный Mailpit");
  const email = crypto.randomUUID() + "@example.test",
    password = "mail-test-12345";
  await page.request.post("/api/register", {
    data: { email, password, name: "Ирина", role: "teacher" },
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
  await page.getByText("Подтвердить почту").click();
  const verify = await link("verify");
  await page.goto("/login" + verify);
  await page.getByText("Подтвердить адрес").click();
  await expect(page.getByText("Почта подтверждена.")).toBeVisible();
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
  await page.getByText("Забыли пароль?").click();
  await page.getByLabel("Ваша почта").fill(email);
  await page.getByText("Запросить ссылку").click();
  const reset = await link("reset");
  await page.goto("/login" + reset);
  await page.reload();
  await page.getByLabel("Новый пароль").fill(password + "new");
  await page.getByText("Обновить пароль").click();
  await expect(page.getByText(/Пароль обновлён/)).toBeVisible();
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
