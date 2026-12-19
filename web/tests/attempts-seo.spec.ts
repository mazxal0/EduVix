import {test,expect} from '@playwright/test';

test('попытки сохраняются отдельно, лимит выдерживает одновременные запросы',async({browser,page})=>{
 const teacher=await browser.newContext(),student=await browser.newContext(),other=await browser.newContext();
 const stamp=Date.now();
 const secret='attempt-test-password';
 try{
  const signup=async(context:typeof teacher,role:string)=>{
   const response=await context.request.post('/api/register',{data:{name:role==='teacher'?'Учитель попыток':'Ученик попыток',email:role+stamp+Math.random().toString(36).slice(2)+'@example.test',password:secret,role}});
   expect(response.status(),await response.text()).toBe(201);
   return response.json();
  };
  await signup(teacher,'teacher');await signup(student,'student');await signup(other,'student');
  const response=await teacher.request.post('/api/teacher/tasks',{data:{title:'Короткая задача',subject:'math',number:1,prompt:'Найдите $2+2$.',answer:'4',points:1}});
  expect(response.status(),await response.text()).toBe(201);
  const task=(await response.json()).id;
  const manual=await teacher.request.post('/api/teacher/tasks',{data:{title:'Обоснование',subject:'math',number:13,prompt:'Обоснуйте ответ.',format:'extended',solution:'Развёрнутый вывод.',points:2}});
  expect(manual.status(),await manual.text()).toBe(201);
  const manualID=(await manual.json()).id;
  const set=await teacher.request.post('/api/teacher/works',{data:{title:'Три попытки',subject:'math',kind:'set',maxAttempts:3,feedback:'last',tasks:[task,manualID]}});
  expect(set.status(),await set.text()).toBe(201);
  const {token}=await set.json();
  const claim=await student.request.post('/api/share/'+token+'/claim',{data:{}});
  const {id}=await claim.json();
  expect((await student.request.post('/api/works/'+id+'/retry',{data:{attempt:1}})).status()).toBe(409);
  const submit=()=>student.request.post('/api/works/'+id+'/submit',{data:{attempt:1,answers:['3','Первое обоснование']}});
  const first=await Promise.all([submit(),submit()]);
  expect(first.map(r=>r.status()).sort()).toEqual([201,409]);
  const detail=await student.request.get('/api/works/'+id);
  expect((await detail.json()).tasks[0]).not.toHaveProperty('answer');
  const repeat=()=>student.request.post('/api/works/'+id+'/retry',{data:{attempt:1}});
  const retries=await Promise.all([repeat(),repeat()]);
  expect(retries.map(r=>r.status()).sort()).toEqual([200,409]);
  expect((await student.request.post('/api/works/'+id+'/submit',{data:{attempt:1,answers:['4','Устаревшая вкладка']}})).status()).toBe(409);
  expect((await student.request.post('/api/works/'+id+'/submit',{data:{answers:['4','Запрос без номера']}})).status()).toBe(409);
  expect((await student.request.post('/api/works/'+id+'/submit',{data:{attempt:2,answers:['4','Второе обоснование']}})).status()).toBe(201);
  const review=await teacher.request.put('/api/teacher/works/'+id+'/review?attempt=1',{data:{points:[0,2]}});
  expect(review.status(),await review.text()).toBe(204);
  const current=await student.request.get('/api/works/'+id);
  expect((await current.json()).score).toBe(1);
  const old=await student.request.get('/api/works/'+id+'?attempt=1');
  expect((await old.json()).score).toBe(2);
  expect((await other.request.get('/api/works/'+id+'?attempt=1')).status()).toBe(404);
  expect(await (await other.request.get('/api/works/'+id+'/history')).json()).toEqual([]);
  expect((await student.request.post('/api/works/'+id+'/retry',{data:{attempt:2}})).status()).toBe(200);
  const third=await student.request.get('/api/works/'+id);
  expect((await third.json()).tasks[0]).not.toHaveProperty('answer');
  expect((await student.request.post('/api/works/'+id+'/submit',{data:{attempt:3,answers:['4','Последнее обоснование']}})).status()).toBe(201);
  expect((await student.request.post('/api/works/'+id+'/retry',{data:{attempt:3}})).status()).toBe(409);
  const history=await (await student.request.get('/api/works/'+id+'/history')).json();
  expect(history.map((r:{attempt_no:number})=>r.attempt_no)).toEqual([1,2,3]);
  const released=await (await student.request.get('/api/works/'+id+'?attempt=1')).json();
  expect(released.answers[0]).toBe('3');expect(released.tasks[0].answer).toBe('4');
  const publishedID=(await (await teacher.request.get('/api/teacher/sets')).json()).find((set:{token:string})=>set.token===token).id;
  expect((await teacher.request.put('/api/teacher/sets/'+publishedID+'/settings',{data:{maxAttempts:2,feedback:'last'}})).status()).toBe(409);
  expect((await teacher.request.put('/api/teacher/sets/'+publishedID+'/settings',{data:{maxAttempts:4,feedback:'never'}})).status()).toBe(204);
  const changed=await (await student.request.get('/api/works/'+id)).json();
  expect(changed.max_attempts).toBe(4);expect(changed.tasks[0]).not.toHaveProperty('answer');
  const analytics=await (await teacher.request.get('/api/analytics')).json();
  expect(analytics.filter((row:{id:number})=>row.id===id)).toHaveLength(3);

  await page.context().addCookies(await teacher.cookies());
  await page.goto('/teacher/analytics');
  await expect(page.getByRole('img',{name:'Изменение среднего результата по дням'})).toBeVisible();
  await expect(page.getByRole('img',{name:'Количество сданных попыток по дням'})).toBeVisible();
  await page.getByText('Данные графиков по дням').click();
  await expect(page.getByRole('table')).toBeVisible();
  await page.goto('/teacher/analytics/'+id+'?attempt=1');
  await expect(page.getByText('Первое обоснование',{exact:true})).toBeVisible();
  await page.getByRole('combobox',{name:'Просмотр попытки'}).selectOption('2');
  await expect(page.getByText('Второе обоснование',{exact:true})).toBeVisible();
 }finally{await teacher.close();await student.close();await other.close()}
});

test('главная, SEO, профиль по карточке и адаптация публичных страниц',async({page,request})=>{
 await page.goto('/');
 await expect(page.getByRole('heading',{level:1})).toContainText('Все занятия');
 await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',/^https?:\/\/[^/]+\/?$/);
 await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content',/social-card.png$/);
 for(const path of ['/features','/about','/faq']){
  await page.goto(path);
  await expect(page.getByRole('heading',{level:1})).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',new RegExp(path+'$'));
 }
 expect(await page.locator('script[type="application/ld+json"]').textContent()).toContain('FAQPage');
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.getByRole('link',{name:'Войти',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Войти в EduVix'})).toBeVisible();
 await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content',/noindex/);
 const sitemap=await request.get('/sitemap.xml');
 expect(await sitemap.text()).toContain('/features');
 expect(await sitemap.text()).not.toContain('/teacher');
 const robot=await request.get('/robots.txt');
 expect(await robot.text()).toContain('Disallow:');
 const image=await request.get('/social-card.png');
 expect(image.headers()['content-type']).toContain('image/png');
 const signup=await page.request.post('/api/register',{data:{name:'Профиль Учителя',email:'profile-'+Date.now()+'@example.test',role:'teacher',password:'profile-test-password'}});
 expect(signup.status(),await signup.text()).toBe(201);
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/teacher');
 const sidebar=page.locator('aside.sidebar');
 await expect(sidebar.getByText('Личный кабинет',{exact:true})).toHaveCount(0);
 await sidebar.getByRole('link',{name:'Профиль: Профиль Учителя, Преподаватель'}).click();
 await expect(page).toHaveURL(/\/teacher\/profile$/);
 await sidebar.getByRole('link',{name:'EduVix — главная'}).click();
 await expect(page).toHaveURL(/\/$/);
 await expect(page.getByRole('link',{name:'Мой кабинет'})).toBeVisible();
});

