import { test, expect } from "@playwright/test";
const account = () => ({terms:'draft-1',
  email: crypto.randomUUID() + "@example.test",
  name: "Test",
  role: "teacher",
  password: "sample-password-edu",
});
test("browser policy and origin boundaries", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["referrer-policy"]).toBe("no-referrer");
  expect(res.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  const nonce = res
    .headers()
    ["content-security-policy"].match(/'nonce-([^']+)'/)?.[1];
  expect(nonce).toBeTruthy();
  expect(await res.text()).toContain('nonce="' + nonce + '"');
  expect(
    (await request.get("/")).headers()["content-security-policy"],
  ).not.toContain(nonce!);
  expect(
    (
      await request.post("/api/login", {
        headers: { origin: "https://other.eduvix.ru" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.get("/api/me", { headers: { host: "alex.eduvix.ru" } })
    ).status(),
  ).toBe(401);
});
test("revoke other sessions and reject incomplete image headers", async ({
  page,
  request,
}) => {
  const data = account(),
    r = page.request;
  expect((await r.post("/api/register", { data })).status()).toBe(201);
  expect((await request.post("/api/login", { data })).ok()).toBeTruthy();
  expect((await r.delete("/api/sessions/others", { data: {} })).status()).toBe(
    204,
  );
  expect((await request.get("/api/me")).status()).toBe(401);
  expect((await r.get("/api/me")).status()).toBe(200);
  expect(
    (
      await r.post("/api/teacher/media", {
        multipart: {
          image: {
            name: "empty.png",
            mimeType: "image/png",
            buffer: Buffer.from("89504e470d0a1a0a", "hex"),
          },
        },
      })
    ).status(),
  ).toBe(400);
});
test("admin email change revokes old access", async ({ page, request }) => {
  test.skip(!process.env.E2E_ADMIN_PASSWORD);
  const data = account();
  const { id } = await (
    await page.request.post("/api/register", { data })
  ).json();
  expect(
    (
      await request.post("/api/login", {
        data: {
          email: "admin@example.test",
          password: process.env.E2E_ADMIN_PASSWORD,
        },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.put("/api/admin/users/" + id, {
        data: { name: "Test", email: account().email },
      })
    ).status(),
  ).toBe(204);
  expect((await page.request.get("/api/me")).status()).toBe(401);
});
