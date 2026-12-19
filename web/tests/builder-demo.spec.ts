import {test,expect} from '@playwright/test';

test('демобанк: 30+30 без дубликатов, сборка, черновик и обратная связь',async({browser,page})=>{
 const stamp=Date.now();
 const password='demo-builder-password';
 const signup=await page.request.post('/api/register',{data:{name:'Тест Конструктора',email:'builder-'+stamp+'@example.test',password,role:'teacher'}});
 expect(signup.status(),await signup.text()).toBe(201);
 const response=await page.request.get('/api/teacher/tasks');
 const bank=await response.json();
 expect(bank.filter((t:{subject:string})=>t.subject==='cs')).toHaveLength(30);
 expect(bank.filter((t:{subject:string})=>t.subject==='math')).toHaveLength(30);
 expect(new Set(bank.map((t:{demo_key:string})=>t.demo_key)).size).toBe(60);
 const imports=await Promise.all([page.request.post('/api/teacher/demo-bank',{data:{}}),page.request.post('/api/teacher/demo-bank',{data:{}})]);
 expect(imports.every(r=>r.status()===204)).toBeTruthy();
 expect(await (await page.request.get('/api/teacher/tasks')).json()).toHaveLength(60);

 await page.goto('/teacher/constructor');
 await page.getByRole('searchbox',{name:'Поиск заданий'}).fill('подсети');
 await expect(page.getByRole('checkbox')).toHaveCount(1);
 await page.getByRole('checkbox').check();
 await page.reload();
 await expect(page.locator('.selected-tasks li')).toHaveCount(1);
 await page.getByRole('searchbox',{name:'Поиск заданий'}).fill('');
 await page.getByRole('button',{name:'+ 5 случайных',exact:true}).click();
 await expect(page.locator('.selected-tasks li')).toHaveCount(6);
 const first=await page.locator('.selected-tasks li strong').first().textContent();
 await page.getByRole('button',{name:'Опустить задание 1',exact:true}).click();
 await expect(page.locator('.selected-tasks li strong').first()).not.toHaveText(first!);
 await page.getByRole('button',{name:'Предпросмотр',exact:true}).click();
 const preview=page.getByRole('dialog',{name:'Предпросмотр варианта'});
 await expect(preview.locator('.preview-question')).toHaveCount(6);
 await expect(preview.getByText('Эталон:')).toHaveCount(0);
 await preview.getByRole('button',{name:'Закрыть'}).click();

 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:'Вариант · 6',exact:true}).click();
 await expect(page.locator('[data-panel="variant"]')).toBeVisible();
 await page.getByRole('button',{name:'К публикации'}).click();
 await page.getByLabel('Название работы').fill('Мой демонабор');
 await page.getByLabel('Лимит времени, мин.').fill('20');
 await page.getByLabel('Попытки',{exact:true}).fill('3');
 await page.getByText('Ответы, срок и инструкция',{exact:true}).click();
 await page.getByLabel('Инструкция ученику').fill('Решайте без калькулятора.');
 await page.getByLabel('Показ эталонов').selectOption('last');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.getByRole('button',{name:'Создать ссылку',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Ссылка создана');
 const list=await (await page.request.get('/api/teacher/sets')).json();
 const published=list.find((s:{title:string})=>s.title==='Мой демонабор');
 const student=await browser.newContext();
 try{
  const register=await student.request.post('/api/register',{data:{name:'Ученик Демо',email:'demo-student-'+stamp+'@example.test',password,role:'student'}});
  expect(register.status(),await register.text()).toBe(201);
  const claim=await student.request.post('/api/share/'+published.token+'/claim',{data:{}});
  expect(claim.ok(),await claim.text()).toBeTruthy();
  const {id}=await claim.json();
  const teacherWork=await (await page.request.get('/api/works/'+id)).json();
  expect(teacherWork.instructions).toBe('Решайте без калькулятора.');
  expect(teacherWork.max_attempts).toBe(3);
  expect(teacherWork.tasks).toHaveLength(6);
  expect(teacherWork.tasks.every((t:{topic:string})=>!!t.topic)).toBeTruthy();
  expect((await student.request.post('/api/works/'+id+'/start',{data:{attempt:1}})).status()).toBe(204);
  const submitted=await student.request.post('/api/works/'+id+'/submit',{data:{attempt:1,answers:teacherWork.tasks.map((t:{answer:string})=>t.answer)}});
  expect(submitted.status(),await submitted.text()).toBe(201);
  const comment=await page.request.put('/api/teacher/works/'+id+'/comment?attempt=1',{data:{comment:'Хорошая работа. Повторите системы счисления.'}});
  expect(comment.status(),await comment.text()).toBe(204);
  const studentWork=await (await student.request.get('/api/works/'+id)).json();
  expect(studentWork.teacher_comment).toBe('Хорошая работа. Повторите системы счисления.');
  expect(studentWork.tasks[0]).not.toHaveProperty('answer');
  expect((await student.request.put('/api/teacher/works/'+id+'/comment?attempt=1',{data:{comment:'Нельзя'}})).status()).toBe(403);
  await page.goto('/teacher/analytics');
  await expect(page.getByRole('heading',{name:'Аналитика',exact:true})).toBeVisible();
  await expect(page.getByText('Сравнивайте результаты по предметам и ученикам.',{exact:true})).toHaveCount(0);
  await expect(page.locator('.heading .eyebrow')).toHaveCount(0);
 }finally{await student.close()}
});

