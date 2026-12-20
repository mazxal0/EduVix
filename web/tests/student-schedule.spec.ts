import {test, expect} from "@playwright/test";
test("student sees own package and class without private data",async({page,request})=>{
 const account=(role:string)=>({terms:"draft-1",email:crypto.randomUUID()+"@example.test",name:"Anna",password:"sample-password",role});
 await request.post("/api/register",{data:account("teacher")});
 const {token}=await (await request.post("/api/teacher/invite",{data:{}})).json();
 expect((await page.request.post("/api/register",{data:{...account("student"),invite:token}})).status()).toBe(201);
 const path="/api/teacher/studio";
 const {pupils,settings}=await (await request.get(path)).json();
 let revision=settings.revision;
 for(const item of [
   {action:"pack",repeat:4,amount:600000,method:"cash"},
   {action:"lesson",subject:"Geometry",repeat:1,duration:60,price:150000,starts:"2035-09-10T11:00",info:{link:"https://example.test/meet",note:"private"}}
 ]){
  const res=await request.post(path,{data:{...item,pupil:pupils[0].id,key:crypto.randomUUID(),revision:revision++}});
  expect(res.ok(),await res.text()).toBeTruthy();
 }
 const url="/api/student/schedule";
 expect(await (await page.request.get(url)).text()).not.toMatch(/private|price|amount|rate/);
 await page.goto("/student");
 const card=page.getByTestId("student-schedule");
 await expect(card).toContainText("· 4");
 await expect(card.getByRole("link")).toHaveAttribute("href","https://example.test/meet");
 await request.post("/api/register",{data:account("student")});
 expect(await (await request.get(url)).json()).toEqual([]);
});
