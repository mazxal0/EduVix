import { test, expect, type APIRequestContext } from "@playwright/test";
async function teacher(r: APIRequestContext) {
  const slug = "alex-" + crypto.randomUUID().slice(0, 8);
  const user = await r.post("/api/register", {
    data: {
      terms: "draft-1",
      name: "Anna",
      email: slug + "@example.test",
      password: "sample-password",
      role: "teacher",
    },
  });
  expect(user.status()).toBe(201);
  expect(
    (
      await r.put("/api/teacher/page", {
        data: {
          slug,
          publication: "draft-1",
          published: true,
          profile: { name: "Anna", subject: "Math", bio: "Classes" },
        },
      })
    ).ok(),
  ).toBeTruthy();
  return slug;
}
const studio = "/api/teacher/studio";
async function book(r: APIRequestContext, slug: string, delay: number, promo="") {
  const starts = new Date(Date.now() + delay);
  expect(
    (
      await r.post("/api/teacher/trials", { data: { starts, duration: 20 } })
    ).status(),
  ).toBe(204);
  const path = "/api/tutors/" + slug + "/trials";
  const slots = await (await r.get(path)).json();
  const { id } = slots.find(
    (s: { starts: string }) => Date.parse(s.starts) === +starts,
  );
  const response = await r.post(path + "/" + id, {
    data: {
      name: "Nina",
      email: "nina@example.test",
      consent: "draft-1",
      source: "vk",promo,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  return { starts, id, token: (await response.json()).token };
}
test("mobile lead to pupil to paid package and first debit", async ({
  page,
  request,
}) => {
  test.setTimeout(40000);
  const r = page.request,
    slug = await teacher(r);
  const campaign={code:"MAY",discount:15,active:true};
  expect((await r.post("/api/teacher/campaigns",{data:campaign})).ok()).toBeTruthy();
  const { starts } = await book(r, slug, 4000,"may");
  await r.post("/api/teacher/campaigns",{data:{...campaign,active:false}});
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/teacher/crm");
  await expect(page.getByText("nina@example.test")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page
    .getByRole("button", { name: "Confirm trial", exact: true })
    .click();
  await expect(page.getByText("Confirmed · vk")).toBeVisible();
  await page.getByLabel("Private note").fill("Algebra");
  await page.getByText("Save note", { exact: true }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect.poll(() => Date.now()).toBeGreaterThan(+starts);
  await expect(page.getByText("Mark trial held")).toBeEnabled();
  await expect(page.getByLabel("Private note")).toHaveValue("Algebra");
  await page.getByText("Mark trial held").click();
  await page.locator("select[name=pupil]").selectOption("0");
  await page.getByText("Link record").click();
  await page.getByText("Record package sale").click();
  await page.locator("input[name=quantity]").fill("4");
  await page.locator("input[name=amount]").fill("6000");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Record transaction" }).click();
  await expect(page.getByText(/Package sold · vk/)).toBeVisible();
  const state = async () => await (await r.get(studio)).json();
  const d = await state();
  expect(d.pupils).toHaveLength(1);
  expect(d.pupils[0].remaining).toBe(4);
  expect(d.ledger).toHaveLength(1);
  const [lead] = await (await r.get("/api/teacher/leads")).json();
  expect(lead.sale).toBe(510000);
  expect(lead.discount).toBe(15);
  await page.getByText("Conversion by source").click();
  await expect(page.getByTestId("source-summary")).toContainText("1/1 · 100%");
  await expect(page.getByTestId("source-summary")).toContainText("0/1");
  const command = async (data: object) =>
    r.post(studio, {
      data: {
        revision: (await state()).settings.revision,
        key: crypto.randomUUID(),
        ...data,
      },
    });
  expect(
    (
      await command({
        action: "pack",
        pupil: lead.pupil,
        lead: lead.id,
        amount: 600000,
        repeat: 4,
        method: "cash",
      })
    ).status(),
  ).toBe(409);
  expect((await state()).ledger).toHaveLength(1);
  const { ids } = await (
    await command({
      action: "lesson",
      pupil: lead.pupil,
      price: 150000,
      starts: "2035-09-10T11:00",
      duration: 60,
      repeat: 1,
      subject: "Math",
    })
  ).json();
  expect((await command({ action: "finish", id: ids[0] })).ok()).toBeTruthy();
  expect((await state()).pupils[0].remaining).toBe(3);
  await teacher(request);
  expect(await (await request.get("/api/teacher/leads")).json()).toEqual([]);
  expect(
    (
      await request.post(studio, {
        data: {
          action: "lead",
          lead: lead.id,
          state: "note",
          note: "other",
          revision: 0,
          key: crypto.randomUUID(),
        },
      })
    ).status(),
  ).toBe(404);
});
test("existing contact is linked without a duplicate", async ({
  request: r,
}) => {
  const slug = await teacher(r);
  const { starts } = await book(r, slug, 2400);
  const [lead] = await (await r.get("/api/teacher/leads")).json();
  const cmd = (revision: number, data: object) =>
    r.post(studio, {
      data: {
        action: "lead",
        lead: lead.id,
        revision,
        key: crypto.randomUUID(),
        ...data,
      },
    });
  const { id } = await (
    await cmd(0, {
      action: "pupil",
      name: "Nina",
      subject: "Math",
      duration: 60,
      rate: 50000,
      info: { phone: "NINA@example.test" },
    })
  ).json();
  await expect.poll(() => Date.now()).toBeGreaterThan(+starts);
  expect((await cmd(1, { state: "attended" })).status()).toBe(200);
  expect((await cmd(2, { state: "linked" })).status()).toBe(409);
  expect((await cmd(2, { state: "linked", pupil: id })).status()).toBe(200);
  expect((await (await r.get(studio)).json()).pupils).toHaveLength(1);
});
test("withdrawal clears notes and stale actions cannot affect a new booking", async ({
  request: r,
}) => {
  const slug = await teacher(r),
    { token, id } = await book(r, slug, 86400000);
  const leads = async () => await (await r.get("/api/teacher/leads")).json();
  const [lead] = await leads();
  const note = (revision: number) =>
    r.post(studio, {
      data: {
        action: "lead",
        state: "note",
        lead: lead.id,
        revision,
        key: crypto.randomUUID(),
        note: "private",
      },
    });
  expect((await note(0)).ok()).toBeTruthy();
  expect(
    (await r.post("/api/trial-withdrawal", { data: { token } })).status(),
  ).toBe(204);
  await r.post("/api/tutors/" + slug + "/trials/" + id, {
    data: { name: "Ben", email: "ben@example.test", consent: "draft-1" },
  });
  expect((await note(1)).status()).toBe(404);
  expect((await leads())[0].memo).toBe("");
});
