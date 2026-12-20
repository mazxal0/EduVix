import {test,expect} from "@playwright/test";
test("plan request, cancellation and single admin approval",async({page,request})=>{
 const r=page.request,path="/api/subscription";
 const {id:owner}=await (await r.post("/api/register",{data:{terms:"draft-1",email:crypto.randomUUID()+"@example.test",name:"Anna",password:"sample-password",role:"teacher"}})).json();
 await page.goto("/teacher/settings");
 const panel=page.getByTestId("subscription");
 await panel.getByText("Year",{exact:true}).click();
 await panel.getByText(/Request plan/).click();
 await panel.getByText("Cancel request").click();
 await expect(panel.getByText(/Request plan/)).toBeVisible();
 const data={plan:"Standard",months:1,amount:1};
 const order=await (await r.post(path,{data})).json();
 expect(order.amount).toBe(39900);
 expect((await r.post(path,{data})).status()).toBe(409);
 const studio=async()=> (await (await r.get("/api/teacher/studio")).json()).settings;
 const activate={action:"activate",owner,id:order.id,months:1,plan:"Standard",note:"Confirmed",revision:(await studio()).revision,key:crypto.randomUUID()};
 expect((await r.post("/api/admin/subscription",{data:activate})).status()).toBe(403);
 if(process.env.E2E_ADMIN_PASSWORD){
 await request.post("/api/login",{data:{email:"admin@example.test",password:process.env.E2E_ADMIN_PASSWORD}});
 expect((await request.post("/api/admin/subscription",{data:activate})).status()).toBe(200);
 expect((await studio()).plan).toBe("Standard");
 expect((await (await r.get(path)).json())[0].status).toBe("approved");
 expect((await request.post("/api/admin/subscription",{data:{...activate,key:crypto.randomUUID(),revision:(await studio()).revision}})).status()).toBe(409);
 }
});
