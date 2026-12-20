import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';

const adminEmail = process.env.E2E_ADMIN_EMAIL ?? 'admin@example.test';
const adminPassword = process.env.E2E_ADMIN_PASSWORD;
const password = 'test-password-2026';
let teacherEmail: string;
let studentEmail: string;
let strangerEmail: string;
let work: number;

async function loginAPI(request: APIRequestContext, email: string, secret: string) {
  const response = await request.post('/api/login', { data: { email, password: secret } });
  expect(response.ok(), await response.text()).toBeTruthy();
}
async function loginUI(page: Page, email: string, secret: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(secret);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
async function jsonId(request: APIRequestContext, route: string, data: unknown) {
  const response = await request.post('/api' + route, { data: data as Record<string, unknown> });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).id as number;
}

test.beforeAll(async ({ request }) => {
  test.skip(!adminPassword, 'Set E2E_ADMIN_PASSWORD for an isolated test database');
  const stamp = Date.now();
  teacherEmail = 'teacher-' + stamp + '@example.test';
  studentEmail = 'student-' + stamp + '@example.test';
  strangerEmail = 'other-' + stamp + '@example.test';
  const registeredTeacher = await request.post('/api/register',{data:{terms:"draft-1",name:'Irina Teacher',email:teacherEmail,role:'teacher',password}});
  expect(registeredTeacher.status(),await registeredTeacher.text()).toBe(201);
  const invite = await request.post('/api/teacher/invite',{data:{}});
  expect(invite.ok(),await invite.text()).toBeTruthy();
  const {token}=await invite.json();
  const registeredStudent=await request.post('/api/register',{data:{terms:"draft-1",name:'Sasha Student',email:studentEmail,role:'student',password,invite:token}});
  expect(registeredStudent.status(),await registeredStudent.text()).toBe(201);
  const {id:student}=await registeredStudent.json();
  const stranger=await request.post('/api/register',{data:{terms:"draft-1",name:'Other Student',email:strangerEmail,role:'student',password}});
  expect(stranger.status(),await stranger.text()).toBe(201);

  await loginAPI(request, teacherEmail, password);
  const task = await jsonId(request, '/teacher/tasks', { title: 'Probability', prompt: 'Probability of heads?', answer: '0,5', subject: 'math', number: 4, points: 2 });
  work = await jsonId(request, '/teacher/works', { title: 'Math practice', subject: 'math', student, tasks: [task] });
});

test('roles, hidden solutions, submission and analytics', async ({ browser, page }) => {
  const outsider = await browser.newContext();
  try {
    await loginAPI(outsider.request, strangerEmail, password);
    expect((await outsider.request.get('/api/works/' + work)).status()).toBe(404);
  } finally { await outsider.close(); }

  await loginUI(page, studentEmail, password);
  await expect(page.getByRole('heading', { name: 'Hello, Sasha!' })).toBeVisible();
  expect((await page.request.get('/api/admin/users')).status()).toBe(403);
  expect((await page.request.get('/api/teacher/tasks')).status()).toBe(403);
  const detail = await page.request.get('/api/works/' + work);
  expect((await detail.json()).tasks[0]).not.toHaveProperty('answer');
  await page.getByRole('main').getByRole('link', { name: 'My assignments' }).click();
  await page.getByRole('link', { name: /Math practice/ }).click();
  await page.getByLabel('Answer 1').fill('0.50');
  await page.getByRole('button', { name: 'Submit assignment' }).click();
  await expect(page.getByRole('status')).toContainText('2 / 2');
  expect((await page.request.post('/api/works/' + work + '/submit', { data: { answers: ['0.5'] } })).status()).toBe(409);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to EduVix' })).toBeVisible();

  await loginUI(page, teacherEmail, password);
  await page.getByRole('link', { name: 'Analytics' }).click();
  await expect(page.getByText('Math practice')).toBeVisible();
  await expect(page.getByText('2 / 2')).toBeVisible();
});

for (const [name, width, height] of [['phone', 390, 844], ['tablet', 820, 1180], ['desktop', 1440, 900]] as const) {
  test('responsive: ' + name, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await loginUI(page, teacherEmail, password);
    await expect(page.getByRole('heading', { name: /Irina/ })).toBeVisible();
    if (width <= 1050) {
      await page.getByRole('button', { name: 'Menu', exact: true }).click();
      const drawer = page.getByRole('dialog', { name: 'Menu' });
      await expect(drawer).toBeVisible();
      await drawer.getByRole('link', { name: 'Builder' }).click();
      await expect(drawer).toBeHidden();
    } else {
      await page.getByRole('button', { name: 'Collapse menu' }).click();
      await expect(page.getByRole('button', { name: 'Expand menu' })).toBeVisible();
      await page.getByRole('button', { name: 'Expand menu' }).click();
      await page.getByRole('link', { name: 'Builder', exact: true }).click();
    }
    await expect(page.getByRole('heading', { name: 'Builder' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('admin permissions and session revocation',async({page,browser})=>{
  const context=await browser.newContext();
  const email='check-'+Date.now()+'@example.test';
  try{
    const created=await context.request.post('/api/register',{data:{terms:"draft-1",name:'Access check',email,password,role:'student'}});
    expect(created.status(),await created.text()).toBe(201);
    await loginUI(page,adminEmail,adminPassword!);
    await expect(page.getByRole('heading',{name:'Platform activity'})).toBeVisible();
    expect((await page.request.post('/api/admin/users',{data:{name:'Test',email:'forbidden@example.test',password,role:'student'}})).status()).toBe(405);
    await page.getByRole('link',{name:'Users'}).click();
    await page.getByRole('searchbox').fill(email);
    await page.getByRole('button',{name:'Edit'}).click();
    await page.getByLabel('Active account').uncheck();
    await page.getByRole('button',{name:'Save account'}).click();
    await expect(page.getByText('Disabled',{exact:true})).toBeVisible();
    expect((await context.request.get('/api/me')).status()).toBe(401);
  }finally{await context.close()}
});

test('teacher creates and assigns task', async ({ page }) => {
  await loginUI(page, teacherEmail, password);
  await page.getByRole('link', { name: 'Task bank' }).click();
  await page.getByRole('button', { name: 'Add task' }).click();
  const title='Binary notation '+Date.now()
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByRole('button',{name:'√x'}).click();
  await expect(page.getByLabel('Question')).toHaveValue('$\\sqrt{x}$');
  await page.getByLabel('Question').fill('Convert binary 101 to decimal.');
  await page.getByLabel('Expected answer').fill('5');
  await page.getByRole('button', { name: 'Save task' }).click();
  await page.locator(".bank-options button").click();
  await expect(page.locator(".library article")).toHaveCount(1);
  await expect(page.getByRole('heading', { name: new RegExp(title) })).toBeVisible();
  await page.getByRole('link', { name: 'Builder', exact: true }).click();
  await page.getByText('My tasks',{exact:true}).click();
  await page.getByRole('checkbox', { name: new RegExp(title) }).check();
  await page.getByRole('button',{name:'Continue to publish'}).click();
  await page.getByLabel('Assignment title').fill('Computer science · binary notation');
  await page.getByLabel('Assignment type').selectOption('direct');
  await page.locator('select[name="student"]').selectOption({ label: 'Sasha Student' });
  await page.getByRole('button', { name: 'Assign' }).click();
  await expect(page.getByRole('status')).toContainText('Assignment created');
});

test('invite active session and share mock exam',async({page,browser})=>{
 const teacher=await browser.newContext();
 try{
  await loginAPI(teacher.request,teacherEmail,password);
  const invite=await teacher.request.post('/api/teacher/invite',{data:{}});
  expect(invite.ok()).toBeTruthy();
  const {token:inviteToken}=await invite.json();
  await loginUI(page,strangerEmail,password);
  await expect(page.getByRole('heading',{name:/Hello/})).toBeVisible();
  await page.goto('/join/'+inviteToken);
  await expect(page.getByText('You are connected to your teacher.')).toBeVisible();
  const roster=await teacher.request.get('/api/teacher/students');
  expect((await roster.json()).some((s:{email:string})=>s.email===strangerEmail)).toBeTruthy();

  const task=await jsonId(teacher.request,'/teacher/tasks',{subject:'math',number:13,title:'Extended response',prompt:'Calculate $x^2$ for $x=2$.',format:'extended',answer:'4',solution:'Criterion: $2^2=4$.',points:2});
  const published=await teacher.request.post('/api/teacher/works',{data:{title:'Share a mock exam',subject:'math',kind:'exam',minutes:5,tasks:[task]}});
  expect(published.status(),await published.text()).toBe(201);
  const {token}=await published.json();
  await page.goto('/share/'+token);
  await page.getByRole('button',{name:'Open assignment'}).click();
  await expect(page.getByRole('button',{name:'Get started'})).toBeVisible();
  const workID=page.url().split('/').at(-1);
  const initial=await page.request.get('/api/works/'+workID);
  expect((await initial.json()).tasks).toEqual([]);
  expect((await page.request.post('/api/works/'+workID+'/submit',{data:{answers:['4']}})).status()).toBe(409);
  await page.getByRole('button',{name:'Get started'}).click();
  await expect(page.locator('.katex').first()).toBeVisible();
  const started=await page.request.get('/api/works/'+workID);
  const detail=await started.json();
  expect(detail.tasks[0]).not.toHaveProperty('answer');
  expect(detail.tasks[0]).not.toHaveProperty('solution');
  await page.reload();
  await expect(page.getByText('Remaining')).toBeVisible();
  const claim=await page.request.post('/api/share/'+token+'/claim',{data:{}});
  expect(String((await claim.json()).id)).toBe(workID);
  const restarted=await page.request.post('/api/works/'+workID+'/start',{data:{}});
  expect(restarted.status()).toBe(204);
  expect((await (await page.request.get('/api/works/'+workID)).json()).ends_at).toBe(detail.ends_at);
  await page.getByLabel('Answer 1').fill('Substitute x=2. Result 4.');
  await page.getByRole('button',{name:'Submit assignment'}).click();
  await expect(page.getByText(/Awaiting review\. Provisional score/)).toBeVisible();
  const reviewed=await teacher.request.put('/api/teacher/works/'+workID+'/review',{data:{points:[1]}});
  expect(reviewed.status(),await reviewed.text()).toBe(204);
  await page.reload();
  await expect(page.getByText('Result: 1 / 2 points')).toBeVisible();
 }finally{await teacher.close()}
});

test('image in S3 available to owner and participant',async({browser})=>{
 test.skip(process.env.E2E_S3!=='1','Test requires S3');
 const teacher=await browser.newContext();
 const student=await browser.newContext();
 try{
  await loginAPI(teacher.request,teacherEmail,password);
  await loginAPI(student.request,studentEmail,password);
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64');
  const response=await teacher.request.post('/api/teacher/media',{multipart:{image:{name:'pixel.png',mimeType:'image/png',buffer:png}}});
  expect(response.status(),await response.text()).toBe(201);
  const {id}=await response.json();
  expect((await student.request.get('/api/media/'+id)).status()).toBe(404);
  const task=await jsonId(teacher.request,'/teacher/tasks',{subject:'cs',number:1,title:'Image',prompt:'[[photo:1]]',answer:'1',points:1,media:[id]});
  const published=await teacher.request.post('/api/teacher/works',{data:{title:'Set with photo',subject:'cs',kind:'set',tasks:[task]}});
  expect(published.status(),await published.text()).toBe(201);
  const {token}=await published.json();
  const claimed=await student.request.post('/api/share/'+token+'/claim',{data:{}});
  expect(claimed.ok(),await claimed.text()).toBeTruthy();
  const image=await student.request.get('/api/media/'+id);
  expect(image.headers()['content-type']).toBe('image/png');
  expect(await image.body()).toEqual(png);
 }finally{await teacher.close();await student.close()}
});
