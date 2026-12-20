import { test, expect, type APIRequestContext } from "@playwright/test";
async function tutor(r: APIRequestContext) {
  const slug = "alex-" + crypto.randomUUID().slice(0, 8);
  expect(
    (
      await r.post("/api/register", {
        data: {
          terms: "draft-1",
          role: "teacher",
          email: slug + "@example.test",
          name: "Alex Morgan",
          password: "example-password",
        },
      })
    ).ok(),
  ).toBeTruthy();
  const profile = {
    name: "Alex",
    subject: "Math",
    bio: "Online lessons",
    telegram: "",
    offer: "",
  };
  expect(
    (
      await r.put("/api/teacher/page", {
        data: { publication: "draft-1", slug, profile, published: true },
      })
    ).ok(),
  ).toBeTruthy();
  return { slug, profile };
}
test("prepaid lessons debit once with exact kopeck remainder", async ({
  page,
}) => {
  const r = page.request,
    url = "/api/teacher/studio";
  await tutor(r);
  let revision = 0;
  async function post(data: object, status = 200) {
    const res = await r.post(url, {
      data: { key: crypto.randomUUID(), revision, ...data },
    });
    expect(res.status(), await res.text()).toBe(status);
    if (status === 200) revision++;
    return res.json();
  }
  const { id: pupil } = await post({
    action: "pupil",
    name: "Anna",
    subject: "Math",
    rate: 100000,
    duration: 60,
  });
  await post({
    action: "pack",
    repeat: 2,
    pupil,
    amount: 150001,
    method: "cash",
  });
  const { ids } = await post({
    action: "lesson",
    pupil,
    price: 100000,
    starts: "2028-03-10T12:00",
    duration: 60,
    subject: "Math",
    repeat: 3,
  });
  await post({ action: "finish", id: ids[0], paid: true }, 400);
  await post({ action: "finish", id: ids[0] });
  await post({ action: "finish", id: ids[0] }, 409);
  await post({ action: "finish", id: ids[1] });
  await post({ action: "finish", id: ids[2] });
  const state = await (await r.get(url)).json();
  expect(state.pupils[0].remaining).toBe(0);
  expect(state.ledger.map((e: { amount: number }) => e.amount)).toEqual([
    -100000, -75001, -75000, 150001,
  ]);
});
test("edit, reorder and publish a teacher site on mobile", async ({ page }) => {
  const { slug, profile } = await tutor(page.request);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/teacher/settings");
  await page.getByText("Edit page", { exact: true }).click();
  for (let n = 1; n <= 2; n++) {
    await page.getByRole("button", { name: /Add section/ }).click();
    await page.getByLabel("Section title " + n).fill("Topic " + n);
    await page.getByLabel("Section text " + n).fill("Body " + n);
  }
  await page.getByRole("button", { name: "Move up" }).last().click();
  await page.locator("input[name=publication]").check();
  await page.getByRole("button", { name: "Update public page" }).click();
  await expect(page.getByText("Page published")).toBeVisible();
  await page.goto("/t/" + slug);
  await expect(page.locator(".tutor-sheet h2")).toHaveText([
    "Topic 2",
    "Topic 1",
  ]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  expect(
    (
      await page.request.put("/api/teacher/page", {
        data: {
          publication: "draft-1",
          slug,
          published: true,
          profile: { ...profile, accent: "invalid" },
        },
      })
    ).status(),
  ).toBe(400);
});
test("bot remains disabled without a token", async ({ page }) => {
  await tutor(page.request);
  expect(
    await (await page.request.get("/api/teacher/telegram")).json(),
  ).toEqual({ enabled: false, linked: false });
});
test("host routes to published tutor only", async ({ page }) => {
  const { slug } = await tutor(page.request);
  const home = await page.request.get("/", {
    headers: { host: slug + ".eduvix.ru" },
  });
  expect(home.status()).toBe(200);
  expect(await home.text()).toContain("Online lessons");
  expect(
    (
      await page.request.get("/", { headers: { host: "admin.eduvix.ru" } })
    ).status(),
  ).toBe(404);
});
test("trial booking is exclusive and private", async ({ page, request }) => {
  const r = page.request,
    { slug } = await tutor(r),
    path = "/api/tutors/" + slug + "/trials",
    admin = "/api/teacher/trials";
  const slot = {
    data: { starts: new Date(Date.now() + 86400000), duration: 45 },
  };
  expect((await r.post(admin, slot)).status()).toBe(204);
  expect((await r.post(admin, slot)).status()).toBe(409);
  const [s] = await (await request.get(path)).json();
  expect(Object.keys(s).sort()).toEqual(["duration", "id", "starts"]);
  const view = page.waitForResponse((r) => r.url().endsWith("/view"));
  await page.goto("/t/" + slug + "?utm_source=vk");
  expect((await view).status()).toBe(204);
  await expect(page.getByText("Book a trial lesson")).toBeVisible();
  const statuses = await Promise.all(
    ["Ana", "Ben"].map(async (name) =>
      (
        await request.post(path + "/" + s.id, {
          data: {
            consent: "draft-1",
            name,
            source: "vk",
            email: "guest@example.test",
          },
        })
      ).status(),
    ),
  );
  expect(await (await r.get("/api/teacher/traffic")).json()).toMatchObject([
    { source: "vk", views: 1, bookings: 1 },
  ]);
  expect(statuses.sort()).toEqual([200, 409]);
  expect(await (await request.get(path)).json()).toEqual([]);
  expect((await (await r.get(admin)).json())[0].email).toBe(
    "guest@example.test",
  );
  expect((await r.delete(admin + "/" + s.id, { data: {} })).status()).toBe(409);
  expect(
    (
      await r.delete(admin + "/" + s.id + "?booked=true", { data: {} })
    ).status(),
  ).toBe(204);
});

test("private withdrawal link is single-use and releases the slot", async ({
  page,
  request,
}) => {
  const r = page.request,
    { slug } = await tutor(r);
  await r.post("/api/teacher/trials", {
    data: { starts: new Date(Date.now() + 86400000), duration: 45 },
  });
  const path = "/api/tutors/" + slug + "/trials";
  const [s] = await (await request.get(path)).json();
  const book = () =>
    request.post(path + "/" + s.id, {
      data: { consent: "draft-1", name: "Guest", email: "test@example.test" },
    });
  const { token } = await (await book()).json();
  await page.goto("/booking#" + token);
  expect(await (await request.get(path)).json()).toEqual([]);
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Cancel and withdraw consent" })
    .click();
  await expect(
    page.getByText("Booking cancelled and contact details removed."),
  ).toBeVisible();
  expect(await (await request.get(path)).json()).toHaveLength(1);
  expect((await book()).ok()).toBeTruthy();
  expect(
    (await request.post("/api/trial-withdrawal", { data: { token } })).status(),
  ).toBe(404);
  expect(await (await request.get(path)).json()).toEqual([]);
});
test("mobile booking and schedule conflict", async ({ page }) => {
  const r = page.request,
    { slug } = await tutor(r);
  await page.setViewportSize({ width: 390, height: 844 });
  const slot = await r.post("/api/teacher/trials", {
    data: { starts: "2035-06-11T09:00:00Z", duration: 45 },
  });
  expect(slot.status()).toBe(204);
  await page.goto("/teacher/crm");
  await page.getByText("Promo codes and referrals").click();
  await page.locator("input[name=code]").fill("CLASS20");
  await page.locator("input[name=discount]").fill("20");
  await page.locator("details form button").first().click();
  const url=await page.getByLabel("Referral link").inputValue();
  expect(url).toContain("/t/"+slug+"?ref=CLASS20");
  await page.goto(url);
  await page.locator("button[aria-pressed]").filter({ hasText: "45" }).click();
  await expect(page.locator("input[name=promo]")).toHaveValue("CLASS20");
  await page.getByLabel("Your name").fill("Alice Teacher");
  await page.getByLabel("Email", { exact: true }).fill("visitor@example.test");
  await page.locator("input[name=consent]").check();
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText(/Trial booked/)).toBeVisible();
  const studio = "/api/teacher/studio";
  const { id } = await (
    await r.post(studio, {
      data: {
        action: "pupil",
        revision: 0,
        key: crypto.randomUUID(),
        name: "Bob",
        duration: 45,
        rate: 500,
        subject: "Math",
      },
    })
  ).json();
  const lesson = await r.post(studio, {
    data: {
      action: "lesson",
      pupil: id,
      revision: 1,
      key: crypto.randomUUID(),
      starts: "2035-06-11T12:15",
      repeat: 1,
      duration: 45,
      price: 500,
      subject: "Math",
    },
  });
  expect(lesson.status(), await lesson.text()).toBe(409);
});
