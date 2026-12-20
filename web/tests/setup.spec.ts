import {test, expect} from "@playwright/test";
test("dashboard tracks onboarding across visits", async ({page})=>{
  const r = await page.request.post("/api/register", {data:{
    terms:"draft-1",email:crypto.randomUUID()+"@example.test",name:"Anna",password:"sample-password",role:"teacher"
  }});
  expect(r.status()).toBe(201);
  await page.goto("/teacher");
  const panel = page.getByTestId("setup");
  await expect(panel).toContainText("0/3");
  await panel.getByRole("button").nth(1).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const added = await page.request.post("/api/teacher/studio",{data:{
    action:"pupil",name:"Nina",subject:"Math",rate:50000,duration:60,revision:0,key:crypto.randomUUID()
  }});
  expect(added.ok(),await added.text()).toBeTruthy();
  await page.reload();
  await expect(panel).toContainText("1/3");
  await expect(panel.getByRole("button").nth(1)).toBeDisabled();
});
