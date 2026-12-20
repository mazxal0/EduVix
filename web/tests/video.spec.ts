import {test,expect} from "@playwright/test";
test("video connections are isolated and removable",async({page,request})=>{
 const add=()=>({terms:"draft-1",email:crypto.randomUUID()+"@example.test",name:"Anna",password:"sample-password",role:"teacher"});
 for(const r of [page.request,request])expect((await r.post("/api/register",{data:add()})).status()).toBe(201);
 const path="/api/teacher/video";
 await page.goto("/teacher/settings");
 await page.getByText("Video meetings",{exact:true}).click();
 const form=page.locator("form").filter({has:page.locator("input[name=token]")}).first();
 await form.locator("input").fill("fake-private-token");
 await form.getByText("Save",{exact:true}).click();
 await expect(form.getByText("Disconnect")).toBeVisible();
 for(const p of ["zoom","vk"]){
 expect((await page.request.put(path+"/"+p,{data:{token:"dummy-access-token"}})).status()).toBe(204);
 }
 expect(await (await page.request.get(path)).json()).toEqual(["telemost","vk","zoom"].map(provider=>({provider})));
 expect(await (await request.get(path)).json()).toEqual([]);
 expect((await request.post(path+"/zoom",{data:{}})).status()).toBe(404);
 await form.getByText("Disconnect").click();
 await expect(form.getByText("Disconnect")).toHaveCount(0);
});
