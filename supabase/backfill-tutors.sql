-- Optional: existing Auth users created before the profile trigger was installed.
insert into public.tutors(id,name,email,timezone)
select u.id,
       left(coalesce(nullif(trim(u.raw_user_meta_data->>'name'),''),split_part(u.email,'@',1),'Преподаватель'),100),
       coalesce(u.email,''),
       coalesce((select name from pg_catalog.pg_timezone_names where name=u.raw_user_meta_data->>'timezone'),'Europe/Moscow')
from auth.users u
on conflict(id) do nothing;
