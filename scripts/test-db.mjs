import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import pg from 'pg'

// An isolated, disposable PostgreSQL cluster. Never connects to a user's database.
const dir = mkdtempSync(join(tmpdir(), 'eduvix-db-test-'))
const bin = process.env.EDUVIX_PG_BIN || '/opt/homebrew/opt/postgresql@16/bin'
const databaseDir = join(dir, 'data')
let started = false,
  passed = 0
const config = {
  host: dir,
  port: 55432,
  user: process.env.USER || 'postgres',
  database: 'postgres',
}
const admin = new pg.Client(config)
const tutorA = '11111111-1111-4111-8111-111111111111',
  tutorB = '22222222-2222-4222-8222-222222222222'
const studentA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  studentB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const lessonA = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',
  lessonB = 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb'
const op = 'cccccccc-1111-4111-8111-cccccccccccc'
async function asRole(role, id, fn) {
  const c = new pg.Client(config)
  await c.connect()
  try {
    await c.query('begin')
    await c.query(`set local role ${role}`)
    if (id) await c.query("select set_config('request.jwt.claim.sub',$1,true)", [id])
    const result = await fn(c)
    await c.query('commit')
    return result
  } catch (e) {
    await c.query('rollback')
    throw e
  } finally {
    await c.end()
  }
}
async function test(name, fn) {
  await fn()
  passed++
  console.log(`✓ ${name}`)
}
try {
  execFileSync(
    join(bin, 'initdb'),
    ['-D', databaseDir, '--auth=trust', '--no-locale', '--encoding=UTF8'],
    { stdio: 'ignore' },
  )
  execFileSync(
    join(bin, 'pg_ctl'),
    [
      '-D',
      databaseDir,
      '-l',
      join(dir, 'postgres.log'),
      '-o',
      `-F -k ${dir} -h '' -p 55432`,
      '-w',
      'start',
    ],
    { stdio: 'ignore' },
  )
  started = true
  await admin.connect()
  await admin.query(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;create schema auth;create schema storage;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,public,storage to anon,authenticated,service_role;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;grant select on storage.objects to authenticated;grant all on storage.objects,storage.buckets to service_role;`)
  for (const file of readdirSync('supabase/migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort())
    await admin.query(readFileSync(join('supabase/migrations', file), 'utf8'))
  await admin.query(
    'insert into auth.users(id,email,raw_user_meta_data) values($1,\'a@example.com\',\'{"name":"Tutor A"}\'),($2,\'b@example.com\',\'{"name":"Tutor B"}\')',
    [tutorA, tutorB],
  )
  await admin.query(
    "insert into public.students(id,tutor_id,name,lesson_price,balance_lessons) values($1,$2,'Student A',1800,4),($3,$4,'Student B',2500,2)",
    [studentA, tutorA, studentB, tutorB],
  )
  await admin.query(
    "insert into public.lessons(id,tutor_id,student_id,title,start_time) values($1,$2,$3,'Algebra',now()+interval '90 minutes'),($4,$5,$6,'Geometry',now()+interval '90 minutes')",
    [lessonA, tutorA, studentA, lessonB, tutorB, studentB],
  )
  await test('all exposed tables have RLS', async () => {
    const r = await admin.query(
      "select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not relrowsecurity",
    )
    assert.equal(r.rowCount, 0)
  })
  await test('tutor sees only own students', () =>
    asRole('authenticated', tutorA, async (c) => {
      const r = await c.query('select id from public.students')
      assert.deepEqual(r.rows, [{ id: studentA }])
    }))
  await test('anonymous has no student access', () =>
    assert.rejects(
      asRole('anon', null, (c) => c.query('select * from public.students')),
      { code: '42501' },
    ))
  await test('balance and Telegram identity cannot be edited directly', async () => {
    for (const column of ['balance_lessons', 'telegram_user_id'])
      await assert.rejects(
        asRole('authenticated', tutorA, (c) =>
          c.query(`update public.students set ${column}=100 where id=$1`, [studentA]),
        ),
        { code: '42501' },
      )
  })
  await test('foreign tutor cannot complete a lesson', () =>
    assert.rejects(
      asRole('authenticated', tutorB, (c) =>
        c.query('select public.complete_lesson($1)', [lessonA]),
      ),
      { code: '42501' },
    ))
  await test('composite foreign key rejects cross-tutor lesson', () =>
    assert.rejects(
      asRole('authenticated', tutorA, (c) =>
        c.query(
          "insert into public.lessons(tutor_id,student_id,title,start_time) values($1,$2,'Invalid',now())",
          [tutorA, studentB],
        ),
      ),
      { code: '23503' },
    ))
  await test('concurrent completion deducts exactly once and queues once', async () => {
    await Promise.all(
      Array.from({ length: 5 }, () =>
        asRole('authenticated', tutorA, (c) =>
          c.query('select public.complete_lesson($1)', [lessonA]),
        ),
      ),
    )
    const s = await admin.query('select balance_lessons from public.students where id=$1', [
      studentA,
    ])
    assert.equal(s.rows[0].balance_lessons, 3)
    const o = await admin.query('select * from public.notification_outbox where dedupe_key=$1', [
      'complete:' + lessonA,
    ])
    assert.equal(o.rowCount, 1)
  })
  await test('replayed concurrent payment counts exactly once', async () => {
    await Promise.all(
      Array.from({ length: 5 }, () =>
        asRole('authenticated', tutorA, (c) =>
          c.query('select public.add_credits($1,4,$2)', [studentA, op]),
        ),
      ),
    )
    const r = await admin.query('select balance_lessons from public.students where id=$1', [
      studentA,
    ])
    assert.equal(r.rows[0].balance_lessons, 7)
    const p = await admin.query('select amount from public.payments where student_id=$1', [
      studentA,
    ])
    assert.equal(p.rowCount, 1)
    assert.equal(Number(p.rows[0].amount), 7200)
  })
  await test('operation key cannot be reused for another amount', () =>
    assert.rejects(
      asRole('authenticated', tutorA, (c) =>
        c.query('select public.add_credits($1,8,$2)', [studentA, op]),
      ),
      { code: 'P0001' },
    ))
  await test('invalid and foreign top-ups are rejected', async () => {
    await assert.rejects(
      asRole('authenticated', tutorA, (c) =>
        c.query('select public.add_credits($1,3,gen_random_uuid())', [studentA]),
      ),
      { code: 'P0001' },
    )
    await assert.rejects(
      asRole('authenticated', tutorB, (c) =>
        c.query('select public.add_credits($1,4,gen_random_uuid())', [studentA]),
      ),
      { code: '42501' },
    )
  })
  await test('bot RPC is unavailable to tutors', () =>
    assert.rejects(
      asRole('authenticated', tutorA, (c) =>
        c.query("select public.bot_bind_student(repeat('a',32),100)"),
      ),
      { code: '42501' },
    ))
  let token
  await test('invite is random, stored as hash, one-time and identity-bound', async () => {
    token = await asRole(
      'authenticated',
      tutorA,
      async (c) =>
        (await c.query('select public.create_student_invite($1) token', [studentA])).rows[0].token,
    )
    assert.match(token, /^[a-f0-9]{32}$/)
    const r = await admin.query('select token_hash from public.student_invites')
    assert.notEqual(r.rows[0].token_hash, token)
    await asRole('service_role', null, (c) =>
      c.query('select public.bot_bind_student($1,9001)', [token]),
    )
    await assert.rejects(
      asRole('service_role', null, (c) =>
        c.query('select public.bot_bind_student($1,9002)', [token]),
      ),
      { code: 'P0001' },
    )
  })
  await test('unauthorized Telegram user cannot submit homework', () =>
    assert.rejects(
      asRole('service_role', null, (c) =>
        c.query('select public.bot_begin_submission($1,9002)', [lessonA]),
      ),
      { code: 'P0001' },
    ))
  let homework
  await test('draft creation is idempotent and empty submission is rejected', async () => {
    homework = await asRole(
      'service_role',
      null,
      async (c) =>
        (await c.query('select public.bot_begin_submission($1,9001) id', [lessonA])).rows[0].id,
    )
    const again = await asRole(
      'service_role',
      null,
      async (c) =>
        (await c.query('select public.bot_begin_submission($1,9001) id', [lessonA])).rows[0].id,
    )
    assert.equal(again, homework)
    await assert.rejects(
      asRole('service_role', null, (c) =>
        c.query('select public.bot_finish_submission(9001,$1)', [homework]),
      ),
      { code: 'P0001' },
    )
  })
  await test('five-photo limit and Telegram photo deduplication', async () => {
    for (let i = 1; i <= 5; i++)
      await asRole('service_role', null, (c) =>
        c.query('select public.bot_attach_photo(9001,$1,$2,$3)', [
          homework,
          i,
          `${tutorA}/${homework}/${i}.jpg`,
        ]),
      )
    await asRole('service_role', null, (c) =>
      c.query('select public.bot_attach_photo(9001,$1,1,$2)', [
        homework,
        `${tutorA}/${homework}/1.jpg`,
      ]),
    )
    await assert.rejects(
      asRole('service_role', null, (c) =>
        c.query('select public.bot_attach_photo(9001,$1,6,$2)', [
          homework,
          `${tutorA}/${homework}/6.jpg`,
        ]),
      ),
      { code: 'P0001' },
    )
    const r = await admin.query(
      'select count(*)::int n from public.homework_attachments where homework_id=$1',
      [homework],
    )
    assert.equal(r.rows[0].n, 5)
  })
  await test('storage access follows attachment ownership', async () => {
    await admin.query(
      "insert into storage.objects(bucket_id,name) values('homework-attachments',$1)",
      [`${tutorA}/${homework}/1.jpg`],
    )
    await asRole('authenticated', tutorA, async (c) =>
      assert.equal((await c.query('select * from storage.objects')).rowCount, 1),
    )
    await asRole('authenticated', tutorB, async (c) =>
      assert.equal((await c.query('select * from storage.objects')).rowCount, 0),
    )
  })
  await test('submission becomes visible in review inbox', async () => {
    await asRole('service_role', null, (c) =>
      c.query('select public.bot_finish_submission(9001,$1)', [homework]),
    )
    await asRole('authenticated', tutorA, async (c) =>
      assert.equal(
        (await c.query("select * from public.homeworks where status='submitted'")).rowCount,
        1,
      ),
    )
    await asRole('authenticated', tutorB, async (c) =>
      assert.equal((await c.query('select * from public.homeworks')).rowCount, 0),
    )
  })
  await test('return requires feedback, accepted review emits one notification', async () => {
    await assert.rejects(
      asRole('authenticated', tutorA, (c) =>
        c.query("select public.review_homework($1,'rejected',null,'')", [homework]),
      ),
      { code: 'P0001' },
    )
    await asRole('authenticated', tutorA, (c) =>
      c.query("select public.review_homework($1,'reviewed',5,'Хорошая работа!')", [homework]),
    )
    await assert.rejects(
      asRole('authenticated', tutorA, (c) =>
        c.query("select public.review_homework($1,'reviewed',5,'Повтор')", [homework]),
      ),
      { code: 'P0001' },
    )
    const r = await admin.query('select * from public.notification_outbox where dedupe_key=$1', [
      'review:' + homework,
    ])
    assert.equal(r.rowCount, 1)
  })
  await test('worker claims have disjoint leases', async () => {
    const [a, b] = await Promise.all([
      asRole('service_role', null, (c) => c.query('select * from public.claim_notifications()')),
      asRole('service_role', null, (c) => c.query('select * from public.claim_notifications()')),
    ])
    assert.equal(a.rowCount + b.rowCount, 2)
    assert.equal(new Set([...a.rows, ...b.rows].map((r) => r.id)).size, 2)
  })
  await test('lesson reminders deduplicate and cancelled lessons are excluded', async () => {
    await admin.query('update public.students set telegram_user_id=9002 where id=$1', [studentB])
    await asRole('service_role', null, (c) => c.query('select public.queue_lesson_reminders()'))
    await asRole('service_role', null, (c) => c.query('select public.queue_lesson_reminders()'))
    let r = await admin.query('select * from public.notification_outbox where dedupe_key=$1', [
      'reminder:' + lessonB,
    ])
    assert.equal(r.rowCount, 1)
    await asRole('authenticated', tutorB, (c) =>
      c.query('select public.cancel_lesson($1)', [lessonB]),
    )
    r = await admin.query('select dead_at from public.notification_outbox where dedupe_key=$1', [
      'reminder:' + lessonB,
    ])
    assert.ok(r.rows[0].dead_at)
  })
  await test('completed Telegram updates are not processed twice', async () => {
    const first = await asRole('service_role', null, (c) =>
      c.query('select public.claim_telegram_update(1000) claimed'),
    )
    assert.equal(first.rows[0].claimed, true)
    await admin.query('update public.telegram_updates set completed_at=now() where update_id=1000')
    const second = await asRole('service_role', null, (c) =>
      c.query('select public.claim_telegram_update(1000) claimed'),
    )
    assert.equal(second.rows[0].claimed, false)
  })
  console.log(`\n${passed} PostgreSQL integration checks passed.`)
} finally {
  await admin.end().catch(() => {})
  if (started)
    execFileSync(join(bin, 'pg_ctl'), ['-D', databaseDir, '-m', 'immediate', '-w', 'stop'], {
      stdio: 'ignore',
    })
  rmSync(dir, { recursive: true, force: true })
}
