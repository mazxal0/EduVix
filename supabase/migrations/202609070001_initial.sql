-- EduVix: tenant boundaries live in PostgreSQL, never in UI state.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create table public.tutors (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 100),
  email text not null,
  timezone text not null default 'Europe/Moscow',
  created_at timestamptz not null default now()
);
create table public.students (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 100),
  subject text not null default '' check (length(subject) <= 120),
  phone text not null default '' check (length(phone) <= 30),
  telegram_user_id bigint check (telegram_user_id > 0),
  balance_lessons integer not null default 0,
  lesson_price numeric(12,2) not null check (lesson_price between 0 and 1000000),
  created_at timestamptz not null default now(),
  unique (id, tutor_id), unique (tutor_id, telegram_user_id)
);
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors(id) on delete cascade,
  student_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 200),
  start_time timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes between 15 and 240),
  external_video_link text not null default '' check (external_video_link = '' or (external_video_link ~ '^https?://' and length(external_video_link) <= 2000)),
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  completed_at timestamptz,
  unique (id, student_id, tutor_id),
  foreign key (student_id, tutor_id) references public.students(id,tutor_id) on delete cascade
);
create table public.homeworks (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors(id) on delete cascade,
  lesson_id uuid not null,
  student_id uuid not null,
  status text not null default 'pending' check (status in ('pending','submitted','reviewed','rejected')),
  grade numeric(5,2) check (grade between 0 and 100),
  teacher_comment text not null default '' check (length(teacher_comment) <= 3000),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (id,tutor_id),
  foreign key (lesson_id,student_id,tutor_id) references public.lessons(id,student_id,tutor_id) on delete cascade
);
create unique index one_open_homework_per_lesson on public.homeworks(lesson_id) where status in ('pending','submitted');
create table public.homework_attachments (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null,
  homework_id uuid not null,
  storage_url text not null unique,
  telegram_update_id bigint unique,
  created_at timestamptz not null default now(),
  foreign key (homework_id,tutor_id) references public.homeworks(id,tutor_id) on delete cascade,
  check (storage_url like tutor_id::text || '/' || homework_id::text || '/%')
);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors(id) on delete cascade,
  student_id uuid not null,
  lesson_count integer not null check (lesson_count in (1,4,8)),
  amount numeric(12,2) not null check (amount >= 0),
  operation_id uuid not null,
  created_at timestamptz not null default now(),
  unique (tutor_id,operation_id),
  foreign key (student_id,tutor_id) references public.students(id,tutor_id) on delete cascade
);
create table public.student_invites (
  token_hash text primary key,
  tutor_id uuid not null,
  student_id uuid not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  foreign key (student_id,tutor_id) references public.students(id,tutor_id) on delete cascade
);
create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null,
  student_id uuid not null,
  dedupe_key text not null unique,
  payload jsonb not null,
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  locked_until timestamptz,
  claim_token uuid,
  sent_at timestamptz,
  dead_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  foreign key (student_id,tutor_id) references public.students(id,tutor_id) on delete cascade
);
create table public.bot_sessions (
  telegram_user_id bigint primary key,
  homework_id uuid not null references public.homeworks(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '24 hours'
);
create table public.telegram_updates (
  update_id bigint primary key,
  completed_at timestamptz,
  locked_until timestamptz not null default now() + interval '2 minutes',
  created_at timestamptz not null default now()
);
create index students_tutor_idx on public.students(tutor_id);
create index students_telegram_idx on public.students(telegram_user_id) where telegram_user_id is not null;
create index lessons_tutor_start_idx on public.lessons(tutor_id,start_time);
create index lessons_reminders_idx on public.lessons(start_time) where status='scheduled';
create index homeworks_tutor_status_idx on public.homeworks(tutor_id,status);
create index homeworks_lesson_idx on public.homeworks(lesson_id,created_at desc);
create index attachments_homework_idx on public.homework_attachments(homework_id);
create index payments_tutor_date_idx on public.payments(tutor_id,created_at);
create index outbox_pending_idx on public.notification_outbox(available_at) where sent_at is null and dead_at is null;

-- Enable RLS on all exposed tables; unprivileged bot tables have NO policies.
alter table public.tutors enable row level security;
alter table public.students enable row level security;
alter table public.lessons enable row level security;
alter table public.homeworks enable row level security;
alter table public.homework_attachments enable row level security;
alter table public.payments enable row level security;
alter table public.student_invites enable row level security;
alter table public.notification_outbox enable row level security;
alter table public.bot_sessions enable row level security;
alter table public.telegram_updates enable row level security;
revoke all on public.tutors,public.students,public.lessons,public.homeworks,public.homework_attachments,public.payments,public.student_invites,public.notification_outbox,public.bot_sessions,public.telegram_updates from anon,authenticated;
grant select on public.tutors,public.students,public.lessons,public.homeworks,public.homework_attachments,public.payments to authenticated;
grant insert (tutor_id,name,subject,phone,lesson_price) on public.students to authenticated;
grant insert (tutor_id,student_id,title,start_time,duration_minutes,external_video_link) on public.lessons to authenticated;
grant all on public.tutors,public.students,public.lessons,public.homeworks,public.homework_attachments,public.payments,public.student_invites,public.notification_outbox,public.bot_sessions,public.telegram_updates to service_role;
create policy own_profile on public.tutors for select to authenticated using (id = (select auth.uid()));
create policy own_students_select on public.students for select to authenticated using (tutor_id = (select auth.uid()));
create policy own_students_insert on public.students for insert to authenticated with check (tutor_id = (select auth.uid()));
create policy own_lessons_select on public.lessons for select to authenticated using (tutor_id = (select auth.uid()));
create policy own_lessons_insert on public.lessons for insert to authenticated with check (tutor_id = (select auth.uid()));
create policy own_homeworks on public.homeworks for select to authenticated using (tutor_id = (select auth.uid()));
create policy own_attachments on public.homework_attachments for select to authenticated using (tutor_id = (select auth.uid()));
create policy own_payments on public.payments for select to authenticated using (tutor_id = (select auth.uid()));

create function private.create_tutor_profile() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_timezone text;
begin
  select name into v_timezone from pg_catalog.pg_timezone_names where name = new.raw_user_meta_data->>'timezone';
  insert into public.tutors(id,name,email,timezone) values(new.id,left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''),split_part(new.email,'@',1),'Преподаватель'),100),coalesce(new.email,''),coalesce(v_timezone,'Europe/Moscow'));
  return new;
end $$;
create trigger create_tutor_after_signup after insert on auth.users for each row execute function private.create_tutor_profile();

create function private.complete_lesson(p_lesson_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_lesson public.lessons; v_balance integer;
begin
  select * into v_lesson from public.lessons where id=p_lesson_id and tutor_id=auth.uid() for update;
  if not found then raise exception 'Занятие не найдено' using errcode='42501'; end if;
  if v_lesson.status='completed' then return; end if;
  if v_lesson.status<>'scheduled' then raise exception 'Занятие отменено'; end if;
  update public.students set balance_lessons=balance_lessons-1 where id=v_lesson.student_id and tutor_id=auth.uid() returning balance_lessons into v_balance;
  update public.lessons set status='completed',completed_at=now() where id=p_lesson_id;
  insert into public.notification_outbox(tutor_id,student_id,dedupe_key,payload) values(v_lesson.tutor_id,v_lesson.student_id,'complete:'||p_lesson_id,jsonb_build_object('kind','lesson_completed','balance',v_balance,'lesson_id',p_lesson_id)) on conflict(dedupe_key) do nothing;
end $$;
create function private.cancel_lesson(p_lesson_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  select status into v_status from public.lessons where id=p_lesson_id and tutor_id=auth.uid() for update;
  if not found then raise exception 'Занятие не найдено' using errcode='42501'; end if;
  if v_status='cancelled' then return; end if;
  if v_status<>'scheduled' then raise exception 'Завершённое занятие нельзя отменить'; end if;
  update public.lessons set status='cancelled' where id=p_lesson_id;
  update public.notification_outbox set dead_at=now(),last_error='Lesson cancelled' where dedupe_key='reminder:'||p_lesson_id and sent_at is null;
end $$;
create function private.add_credits(p_student_id uuid,p_count integer,p_operation_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_student public.students; v_existing public.payments; v_inserted uuid;
begin
  if p_count is null or p_count not in (1,4,8) or p_operation_id is null then raise exception 'Недопустимое пополнение'; end if;
  select * into v_student from public.students where id=p_student_id and tutor_id=auth.uid() for update;
  if not found then raise exception 'Ученик не найден' using errcode='42501'; end if;
  insert into public.payments(tutor_id,student_id,lesson_count,amount,operation_id) values(auth.uid(),p_student_id,p_count,p_count*v_student.lesson_price,p_operation_id) on conflict(tutor_id,operation_id) do nothing returning id into v_inserted;
  if v_inserted is null then
    select * into v_existing from public.payments where tutor_id=auth.uid() and operation_id=p_operation_id;
    if v_existing.student_id<>p_student_id or v_existing.lesson_count<>p_count then raise exception 'Идентификатор оплаты уже использован'; end if;
    return;
  end if;
  update public.students set balance_lessons=balance_lessons+p_count where id=p_student_id;
end $$;
create function private.review_homework(p_homework_id uuid,p_status text,p_grade numeric,p_comment text) returns void language plpgsql security definer set search_path = '' as $$
declare v_hw public.homeworks;
begin
  if p_status is null or p_status not in ('reviewed','rejected') then raise exception 'Недопустимый статус'; end if;
  if p_grade is not null and (p_grade<0 or p_grade>100 or p_grade='NaN'::numeric) then raise exception 'Оценка: от 0 до 100'; end if;
  if length(coalesce(p_comment,''))>3000 or (p_status='rejected' and length(trim(coalesce(p_comment,'')))=0) then raise exception 'Добавьте комментарий для доработки (до 3000 символов)'; end if;
  select * into v_hw from public.homeworks where id=p_homework_id and tutor_id=auth.uid() for update;
  if not found then raise exception 'Работа не найдена' using errcode='42501'; end if;
  if v_hw.status<>'submitted' then raise exception 'Работа уже проверена или ещё не отправлена'; end if;
  update public.homeworks set status=p_status,grade=p_grade,teacher_comment=coalesce(p_comment,''),reviewed_at=now() where id=p_homework_id;
  insert into public.notification_outbox(tutor_id,student_id,dedupe_key,payload) values(v_hw.tutor_id,v_hw.student_id,'review:'||p_homework_id,jsonb_build_object('kind','homework_reviewed','status',p_status,'grade',p_grade,'comment',coalesce(p_comment,''),'lesson_id',v_hw.lesson_id));
end $$;
create function private.create_student_invite(p_student_id uuid) returns text language plpgsql security definer set search_path = '' as $$
declare v_token text := replace(gen_random_uuid()::text,'-',''); v_student public.students;
begin
  select * into v_student from public.students where id=p_student_id and tutor_id=auth.uid() for update;
  if not found then raise exception 'Ученик не найден' using errcode='42501'; end if;
  if v_student.telegram_user_id is not null then raise exception 'Telegram уже подключён'; end if;
  insert into public.student_invites(token_hash,tutor_id,student_id) values(encode(sha256(convert_to(v_token,'UTF8')),'hex'),auth.uid(),p_student_id) on conflict(student_id) do update set token_hash=excluded.token_hash,expires_at=now()+interval '7 days',used_at=null;
  return v_token;
end $$;
-- Public RPC wrappers run as invoker. Elevated implementations stay unexposed.
create function public.complete_lesson(p_lesson_id uuid) returns void language sql security invoker set search_path='' as $$ select private.complete_lesson(p_lesson_id) $$;
create function public.cancel_lesson(p_lesson_id uuid) returns void language sql security invoker set search_path='' as $$ select private.cancel_lesson(p_lesson_id) $$;
create function public.add_credits(p_student_id uuid,p_count integer,p_operation_id uuid) returns void language sql security invoker set search_path='' as $$ select private.add_credits(p_student_id,p_count,p_operation_id) $$;
create function public.review_homework(p_homework_id uuid,p_status text,p_grade numeric,p_comment text) returns void language sql security invoker set search_path='' as $$ select private.review_homework(p_homework_id,p_status,p_grade,p_comment) $$;
create function public.create_student_invite(p_student_id uuid) returns text language sql security invoker set search_path='' as $$ select private.create_student_invite(p_student_id) $$;
revoke all on function public.complete_lesson(uuid),public.cancel_lesson(uuid),public.add_credits(uuid,integer,uuid),public.review_homework(uuid,text,numeric,text),public.create_student_invite(uuid) from public,anon;
grant execute on function public.complete_lesson(uuid),public.cancel_lesson(uuid),public.add_credits(uuid,integer,uuid),public.review_homework(uuid,text,numeric,text),public.create_student_invite(uuid) to authenticated;
revoke all on all functions in schema private from public,anon,authenticated;
grant execute on function private.complete_lesson(uuid),private.cancel_lesson(uuid),private.add_credits(uuid,integer,uuid),private.review_homework(uuid,text,numeric,text),private.create_student_invite(uuid) to authenticated;

-- Private storage: URLs in the table are paths, never public URLs.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('homework-attachments','homework-attachments',false,10485760,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy tutor_can_read_homework_objects on storage.objects for select to authenticated using (bucket_id='homework-attachments' and exists(select 1 from public.homework_attachments a where a.storage_url=name and a.tutor_id=(select auth.uid())));
