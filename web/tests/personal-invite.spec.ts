import { test, expect, type APIRequestContext } from "@playwright/test";
import type { Studio } from "../app/studio-model";
const password = "private-teacher-test";
const account = (role = "student") => ({
  role,
  name: role === "teacher" ? "Анна Иванова" : "Маша",
  password,
  email: crypto.randomUUID() + "@example.test",
});
async function post(
  r: APIRequestContext,
  path: string,
  data: object,
  status = 200,
) {
  const res = await r.post("/api/" + path, { data });
  expect(res.status(), await res.text()).toBe(status);
  if (status !== 204) return res.json();
}
const snapshot = async (r: APIRequestContext): Promise<Studio> =>
  (await r.get("/api/teacher/studio")).json();
async function command(r: APIRequestContext, data: object) {
  return post(r, "teacher/studio", {
    key: crypto.randomUUID(),
    revision: (await snapshot(r)).settings.revision,
    ...data,
  });
}
const record = {
  action: "pupil",
  name: "Мария Петрова",
  subject: "Физика",
  duration: 60,
  rate: 150000,
  info: { notes: "Только для учителя" },
};
const endpoint = (id: number) => "teacher/pupils/" + id + "/invite";
test("личная ссылка — одновременная регистрация, права, отзыв, архив и попытка связать второй раз", async ({
  request,
  playwright,
  baseURL,
}) => {
  const [a, b, other] = await Promise.all(
    [0, 1, 2].map(() => playwright.request.newContext({ baseURL })),
  );
  try {
    await post(request, "register", account("teacher"), 201);
    await post(other, "register", account("teacher"), 201);
    const { id } = await command(request, record);
    await post(other, endpoint(id), {}, 404);
    const issue = () => post(request, endpoint(id), {}, 201);
    const old = await issue();
    const updated = await issue();
    expect(updated.token).not.toBe(old.token);
    await post(a, "register", { ...account(), invite: old.token }, 410);
    expect(
      (await request.delete("/api/" + endpoint(id), { data: {} })).status(),
    ).toBe(204);
    await post(a, "register", { ...account(), invite: updated.token }, 410);
    const archive = await issue();
    await command(request, { ...record, id, archived: true });
    await post(request, endpoint(id), {}, 409);
    await command(request, { ...record, id });
    await post(a, "register", { ...account(), invite: archive.token }, 410);
    const { token } = await issue();
    const detail = await (await a.get("/api/join/" + token)).json();
    expect(detail).toEqual({ teacher: "Анна Иванова", personal: true });
    expect(JSON.stringify(await snapshot(request))).not.toContain(token);
    const users = [account(), account()];
    const contexts = [a, b];
    const results = await Promise.all(
      contexts.map((c, i) =>
        c.post("/api/register", { data: { ...users[i], invite: token } }),
      ),
    );
    expect(results.map((r) => r.status()).sort()).toEqual([201, 410]);
    const win = results.findIndex((r) => r.status() === 201);
    const student = contexts[win],
      loser = contexts[1 - win];
    const u = await results[win].json();
    await post(student, "join/" + token, {}, 204);
    await post(loser, "register", users[1 - win], 201);
    await post(loser, "join/" + token, {}, 410);
    await post(student, endpoint(id), {}, 403);
    await post(request, endpoint(id), {}, 409);
    expect((await snapshot(request)).pupils).toMatchObject([
      { id, account: u.id, name: record.name, info: record.info },
    ]);
    const second = await command(request, record);
    const invite = await post(request, endpoint(second.id), {}, 201);
    await post(student, "join/" + invite.token, {}, 409);
    await post(loser, "join/" + invite.token, {}, 204);
    const general = await post(request, "teacher/invite", {});
    await post(loser, "join/" + general.token, {}, 204);
    expect((await snapshot(request)).pupils).toHaveLength(2);
    expect(
      (await (await request.get("/api/teacher/students")).json()).length,
    ).toBe(2);
  } finally {
    await Promise.all([a, b, other].map((r) => r.dispose()));
  }
});
