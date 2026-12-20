import {test,expect} from "@playwright/test";
import {noun,translator} from "../app/messages";

test.use({locale:"ru-RU"});
test("public pages fit small screens and FAQ focuses one answer",async({page})=>{
  await page.setViewportSize({width:360,height:800});
  for(const path of ["/","/about","/features","/login","/login?register=1","/faq"]){
    await page.goto(path);
    await page.evaluate(()=>document.fonts.ready);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth),path).toBeLessThanOrEqual(360);
  }
  const questions=page.locator(".faq-list summary");
  await questions.first().click();
  await questions.nth(1).click();
  await expect(page.locator(".faq-list details[open]")).toHaveCount(1);
});
test("plural forms",()=>{
  expect([1,2,11,21].map(n=>noun(translator("ru"),"task",n))).toEqual(["задание","задания","заданий","задание"]);
});
test("language persists across routes, forms, task lists and snapshots", async ({page})=>{
  await page.goto("/");
  const lang=page.locator("html");
  await expect(lang).toHaveAttribute("lang","ru");
  await expect(page.getByText("Время учить.")).toBeVisible();
  for(const width of [1440,390,768,375]){
    await page.setViewportSize({width,height:880});
    await page.evaluate(()=>document.fonts.ready);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({path:"../work/edu-ru-"+width+".png"});
  }
  await page.goto("/features");
  await page.getByRole("button",{name:"EN",exact:true}).click();
  await expect(lang).toHaveAttribute("lang","en");
  await expect(page.getByRole("heading",{name:"Teaching tools."})).toBeVisible();
  await page.goto("/login?register=1");
  await page.getByLabel("Name",{exact:true}).fill("Ирина");
  await page.getByRole("button",{name:"RU",exact:true}).click();
  await expect(page.getByLabel("Имя",{exact:true})).toHaveValue("Ирина");
  const api=page.request;
  expect((await (await api.post("/api/login",{data:{email:"invalid@example.test",password:"invalid-1234"}})).json()).error).toMatch(/[а-я]/);
  const register=await api.post("/api/register",{data:{terms:"draft-1",role:"teacher",name:"Ирина",email:crypto.randomUUID()+"@example.test",password:"test-password-2026"}});
  expect(register.ok()).toBeTruthy();
  await page.setViewportSize({width:1440,height:910});
  await page.goto("/teacher/constructor");
  await expect(page.getByText("Кратчайший маршрут")).toBeVisible();
  const task=(await (await api.get("/api/teacher/tasks")).json()).find((v:{demo_key:string})=>v.demo_key==="cs-01");
  const set=await api.post("/api/teacher/works",{data:{kind:"set",title:"Контрольная",subject:"cs",tasks:[task.id]}});
  expect(set.status(),await set.text()).toBe(201);
  const {token}=await set.json();
  await expect(page.locator("aside.sidebar .locale-switch")).toHaveCount(0);
  await page.goto("/teacher/profile");
  await expect(page.locator(".account-options details[open]")).toHaveCount(0);
  await page.getByRole("button",{name:"EN",exact:true}).click();
  await expect(lang).toHaveAttribute("lang","en");
  await page.goto("/teacher/constructor");
  await expect(page.getByText("Shortest route")).toBeVisible();
  await page.reload();
  await expect(lang).toHaveAttribute("lang","en");
  await api.post("/api/register",{data:{terms:"draft-1",role:"student",name:"Alex",email:crypto.randomUUID()+"@example.test",password:"test-password-2026"}});
  const claim=await api.post("/api/share/"+token+"/claim",{data:{}});
  const paper=await (await api.get("/api/works/"+(await claim.json()).id)).json();
  expect(paper.tasks[0].title).toBe("Кратчайший маршрут");
  expect(paper.tasks[0].answer).toBeUndefined();
});