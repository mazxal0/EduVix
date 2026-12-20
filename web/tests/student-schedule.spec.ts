import {calendarEvent} from "../app/lesson-calendar";
import {test, expect} from "@playwright/test";
test("calendar uses UTC, folds UTF-8 and escapes line breaks",()=>{
 const content=calendarEvent({id:42,starts:"2030-01-02T10:00:00+03:00",duration:45,subject:"Алгебра".repeat(12),link:"https://example.test/meet"},"Anna\r\nEND:VEVENT");
 expect(content).toContain("DTSTART:20300102T070000Z");
 expect(content).toContain("DTEND:20300102T074500Z");
 expect(content).toContain("TRIGGER:-PT15M");
 expect(content.split("\r\n").filter(x=>x==="END:VEVENT")).toHaveLength(1);
 expect(content.split("\r\n").every(x=>Buffer.byteLength(x)<=75)).toBeTruthy();
});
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
 const file=page.waitForEvent("download");
 await card.getByText("Add to calendar").click();
 expect((await file).suggestedFilename()).toMatch(/lesson-\d+\.ics/);
 await request.post("/api/register",{data:account("student")});
 expect(await (await request.get(url)).json()).toEqual([]);
});
