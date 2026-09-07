-- One parent may link multiple children, including children of the same tutor.
alter table public.students drop constraint students_tutor_id_telegram_user_id_key;

create function public.bot_bind_student(p_token text,p_telegram_user_id bigint) returns text language plpgsql security invoker set search_path='' as $$
declare v_invite public.student_invites; v_student public.students;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_token !~ '^[a-f0-9]{32}$' then raise exception 'Некорректное приглашение'; end if;
  select * into v_invite from public.student_invites where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex');
  if not found then raise exception 'Приглашение не найдено. Попросите новую ссылку у преподавателя.'; end if;
  select * into v_student from public.students where id=v_invite.student_id for update;
  select * into v_invite from public.student_invites where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') for update;
  if not found or v_invite.expires_at<now() then raise exception 'Ссылка устарела. Попросите новую у преподавателя.'; end if;
  if v_invite.used_at is not null then
    if v_student.telegram_user_id=p_telegram_user_id then return v_student.name; end if;
    raise exception 'Приглашение уже использовано';
  end if;
  if v_student.telegram_user_id is not null then raise exception 'Этот ученик уже подключён'; end if;
  update public.students set telegram_user_id=p_telegram_user_id where id=v_student.id;
  update public.student_invites set used_at=now() where student_id=v_student.id;
  return v_student.name;
end $$;

create function public.bot_begin_submission(p_lesson_id uuid,p_telegram_user_id bigint) returns uuid language plpgsql security invoker set search_path='' as $$
declare v_lesson public.lessons; v_hw public.homeworks; v_id uuid;
begin
  select l.* into v_lesson from public.lessons l join public.students s on s.id=l.student_id where l.id=p_lesson_id and s.telegram_user_id=p_telegram_user_id for update of l;
  if not found or v_lesson.status<>'completed' then raise exception 'Занятие недоступно для отправки работы'; end if;
  select * into v_hw from public.homeworks where lesson_id=p_lesson_id order by created_at desc,id desc limit 1;
  if found and v_hw.status in ('submitted','reviewed') then raise exception 'Работа уже отправлена или принята'; end if;
  if v_hw.id is not null and v_hw.status='pending' then v_id:=v_hw.id;
  else
    insert into public.homeworks(tutor_id,lesson_id,student_id) values(v_lesson.tutor_id,p_lesson_id,v_lesson.student_id) returning id into v_id;
  end if;
  insert into public.bot_sessions(telegram_user_id,homework_id) values(p_telegram_user_id,v_id) on conflict(telegram_user_id) do update set homework_id=excluded.homework_id,expires_at=now()+interval '24 hours';
  return v_id;
end $$;

create function public.bot_attach_photo(p_telegram_user_id bigint,p_homework_id uuid,p_update_id bigint,p_storage_path text) returns integer language plpgsql security invoker set search_path='' as $$
declare v_session public.bot_sessions; v_hw public.homeworks; v_count integer;
begin
  select * into v_session from public.bot_sessions where telegram_user_id=p_telegram_user_id for update;
  if not found or v_session.expires_at<now() or v_session.homework_id<>p_homework_id then raise exception 'Сессия истекла. Выберите задание заново.'; end if;
  select h.* into v_hw from public.homeworks h join public.students s on s.id=h.student_id where h.id=p_homework_id and s.telegram_user_id=p_telegram_user_id for update of h;
  if not found or v_hw.status<>'pending' then raise exception 'Работа уже отправлена'; end if;
  select count(*) into v_count from public.homework_attachments where homework_id=p_homework_id;
  if exists(select 1 from public.homework_attachments where telegram_update_id=p_update_id and homework_id=p_homework_id) then return v_count; end if;
  if v_count>=5 then raise exception 'Можно отправить не больше 5 фотографий'; end if;
  if p_storage_path<>v_hw.tutor_id::text||'/'||p_homework_id::text||'/'||p_update_id::text||'.jpg' then raise exception 'Недопустимый путь файла'; end if;
  insert into public.homework_attachments(tutor_id,homework_id,storage_url,telegram_update_id) values(v_hw.tutor_id,p_homework_id,p_storage_path,p_update_id);
  return v_count+1;
end $$;

create function public.bot_finish_submission(p_telegram_user_id bigint,p_homework_id uuid) returns integer language plpgsql security invoker set search_path='' as $$
declare v_hw public.homeworks; v_count integer;
begin
  perform 1 from public.bot_sessions where telegram_user_id=p_telegram_user_id and homework_id=p_homework_id and expires_at>now() for update;
  if not found then raise exception 'Выберите задание заново'; end if;
  select h.* into v_hw from public.homeworks h join public.students s on s.id=h.student_id where h.id=p_homework_id and s.telegram_user_id=p_telegram_user_id for update of h;
  if not found then raise exception 'Работа не найдена'; end if;
  select count(*) into v_count from public.homework_attachments where homework_id=p_homework_id;
  if v_count=0 then raise exception 'Сначала отправьте хотя бы одну фотографию'; end if;
  if v_hw.status='submitted' then return v_count; end if;
  if v_hw.status<>'pending' then raise exception 'Работа уже проверена'; end if;
  update public.homeworks set status='submitted',created_at=now() where id=p_homework_id;
  return v_count;
end $$;

create function public.claim_telegram_update(p_update_id bigint) returns boolean language plpgsql security invoker set search_path='' as $$
declare v_inserted bigint; v_update public.telegram_updates;
begin
  insert into public.telegram_updates(update_id) values(p_update_id) on conflict do nothing returning update_id into v_inserted;
  if v_inserted is not null then return true; end if;
  select * into v_update from public.telegram_updates where update_id=p_update_id for update;
  if v_update.completed_at is not null then return false; end if;
  if v_update.locked_until>now() then raise exception 'Update is being processed'; end if;
  update public.telegram_updates set locked_until=now()+interval '2 minutes' where update_id=p_update_id;
  return true;
end $$;

create function public.queue_lesson_reminders() returns void language sql security invoker set search_path='' as $$
  insert into public.notification_outbox(tutor_id,student_id,dedupe_key,payload)
  select l.tutor_id,l.student_id,'reminder:'||l.id,jsonb_build_object('kind','lesson_reminder','start_time',l.start_time,'link',l.external_video_link,'timezone',t.timezone,'lesson_id',l.id)
  from public.lessons l join public.tutors t on t.id=l.tutor_id join public.students s on s.id=l.student_id
  where l.status='scheduled' and l.start_time>now() and l.start_time<=now()+interval '2 hours' and s.telegram_user_id is not null
  on conflict(dedupe_key) do nothing
$$;
create function public.claim_notifications() returns table(id uuid,claim_token uuid,student_id uuid,payload jsonb,telegram_user_id bigint,attempts integer) language plpgsql security invoker set search_path='' as $$
begin
  -- Drop reminders that became stale during downtime.
  update public.notification_outbox o set dead_at=now(),last_error='Reminder expired or lesson cancelled'
  where o.sent_at is null and o.dead_at is null and o.payload->>'kind'='lesson_reminder'
    and not exists(select 1 from public.lessons l where l.id=(o.payload->>'lesson_id')::uuid and l.status='scheduled' and l.start_time>now());
  return query with ready as (
    select o.id from public.notification_outbox o join public.students s on s.id=o.student_id
    where o.sent_at is null and o.dead_at is null and o.available_at<=now() and (o.locked_until is null or o.locked_until<now()) and s.telegram_user_id is not null
    order by o.available_at limit 10 for update of o skip locked
  ), claimed as (
    update public.notification_outbox o set locked_until=now()+interval '5 minutes',claim_token=gen_random_uuid(),attempts=o.attempts+1 from ready r where o.id=r.id returning o.*
  ) select c.id,c.claim_token,c.student_id,c.payload,s.telegram_user_id,c.attempts from claimed c join public.students s on s.id=c.student_id;
end $$;

revoke all on function public.bot_bind_student(text,bigint),public.bot_begin_submission(uuid,bigint),public.bot_attach_photo(bigint,uuid,bigint,text),public.bot_finish_submission(bigint,uuid),public.claim_telegram_update(bigint),public.queue_lesson_reminders(),public.claim_notifications() from public,anon,authenticated;
grant execute on function public.bot_bind_student(text,bigint),public.bot_begin_submission(uuid,bigint),public.bot_attach_photo(bigint,uuid,bigint,text),public.bot_finish_submission(bigint,uuid),public.claim_telegram_update(bigint),public.queue_lesson_reminders(),public.claim_notifications() to service_role;
