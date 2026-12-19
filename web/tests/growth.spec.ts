import {test,expect,type APIRequestContext} from "@playwright/test";
async function tutor(r:APIRequestContext){
 const slug="alex-"+crypto.randomUUID().slice(0,8);
 expect((await r.post("/api/register",{data:{role:"teacher",email:slug+"@example.test",name:"Alex Morgan",password:"example-password"}})).ok()).toBeTruthy()
 const profile={name:"Alex",subject:"Math",bio:"Online lessons",telegram:"",offer:""};
 expect((await r.put("/api/teacher/page",{data:{slug,profile,published:true}})).ok()).toBeTruthy()
 return {slug,profile}
}
test("bot remains disabled without a token",async({page})=>{
 await tutor(page.request)
 expect(await (await page.request.get("/api/teacher/telegram")).json()).toEqual({enabled:false,linked:false})
})
test("host routes to published tutor only",async({page})=>{
 const {slug}=await tutor(page.request)
 const home=await page.request.get("/",{headers:{host:slug+".eduvix.ru"}})
 expect(home.status()).toBe(200)
 expect(await home.text()).toContain("Online lessons")
 expect((await page.request.get("/",{headers:{host:"admin.eduvix.ru"}})).status()).toBe(404)
})
test("trial booking is exclusive and private",async({page,request})=>{
 const r=page.request,{slug}=await tutor(r),path="/api/tutors/"+slug+"/trials",admin="/api/teacher/trials";
 const slot={data:{starts:new Date(Date.now()+86400000),duration:45}};
 expect((await r.post(admin,slot)).status()).toBe(204)
 expect((await r.post(admin,slot)).status()).toBe(409)
 const [s]=await (await request.get(path)).json()
 expect(Object.keys(s).sort()).toEqual(["duration","id","starts"])
 const view=page.waitForResponse(r=>r.url().endsWith("/view"));
 await page.goto("/t/"+slug+"?utm_source=vk")
 expect((await view).status()).toBe(204)
 await expect(page.getByText("Book a trial lesson")).toBeVisible()
 const statuses=await Promise.all(["Ana","Ben"].map(async name=>(await request.post(path+"/"+s.id,{data:{name,source:"vk",email:"guest@example.test"}})).status()))
 expect(await (await r.get("/api/teacher/traffic")).json()).toMatchObject([{source:"vk",views:1,bookings:1}])
 expect(statuses.sort()).toEqual([204,409])
 expect(await (await request.get(path)).json()).toEqual([])
 expect((await (await r.get(admin)).json())[0].email).toBe("guest@example.test")
 expect((await r.delete(admin+"/"+s.id,{data:{}})).status()).toBe(409)
 expect((await r.delete(admin+"/"+s.id+"?booked=true",{data:{}})).status()).toBe(204)
})
