CREATE TABLE IF NOT EXISTS users (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 email text NOT NULL UNIQUE, name text NOT NULL,
 role text NOT NULL CHECK (role IN ('admin','teacher','student')),
 password_hash text NOT NULL, active boolean NOT NULL DEFAULT true,
 theme text NOT NULL DEFAULT 'light' CHECK (theme IN ('light','dark')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 token text PRIMARY KEY, user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS roster (
 teacher_id bigint NOT NULL REFERENCES users(id), student_id bigint NOT NULL REFERENCES users(id),
 PRIMARY KEY(teacher_id,student_id)
);
CREATE TABLE IF NOT EXISTS tasks (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 teacher_id bigint NOT NULL REFERENCES users(id),
 subject text NOT NULL CHECK (subject IN ('cs','math')),
 number int NOT NULL CHECK(number BETWEEN 1 AND 99),
 title text NOT NULL, prompt text NOT NULL, answer text NOT NULL,
 points int NOT NULL CHECK(points BETWEEN 1 AND 10)
);
CREATE TABLE IF NOT EXISTS works (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 teacher_id bigint NOT NULL REFERENCES users(id), student_id bigint NOT NULL REFERENCES users(id),
 subject text NOT NULL CHECK (subject IN ('cs','math')),
 title text NOT NULL, due_date date,
 tasks jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS works_teacher ON works(teacher_id,id);
CREATE INDEX IF NOT EXISTS works_student ON works(student_id,id);
CREATE TABLE IF NOT EXISTS attempts (
 work_id bigint PRIMARY KEY REFERENCES works(id), answers jsonb NOT NULL,
 marks jsonb NOT NULL, score int NOT NULL, total int NOT NULL CHECK(total > 0),
 submitted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS media (
 id text PRIMARY KEY, teacher_id bigint NOT NULL REFERENCES users(id)
);
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS topic text NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS difficulty text NOT NULL DEFAULT 'basic';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS estimate int NOT NULL DEFAULT 5;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS comparison text NOT NULL DEFAULT 'auto';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS demo_key text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS demo_imports(teacher_id bigint PRIMARY KEY REFERENCES users(id),version text NOT NULL);
ALTER TABLE works ADD COLUMN IF NOT EXISTS instructions text NOT NULL DEFAULT '';
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS teacher_comment text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS invite text;
CREATE UNIQUE INDEX IF NOT EXISTS users_invite ON users(invite);
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS format text NOT NULL DEFAULT 'short';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS solution text NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS media jsonb NOT NULL DEFAULT '[]';
CREATE TABLE IF NOT EXISTS sets (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 teacher_id bigint NOT NULL REFERENCES users(id),
 token text NOT NULL UNIQUE, subject text NOT NULL, title text NOT NULL,
 tasks jsonb NOT NULL, kind text NOT NULL CHECK(kind IN ('set','exam')),
 minutes int NOT NULL CHECK(minutes BETWEEN 0 AND 600),
 due_date date
);
ALTER TABLE sets ADD COLUMN IF NOT EXISTS instructions text NOT NULL DEFAULT '';
ALTER TABLE works ADD COLUMN IF NOT EXISTS set_id bigint REFERENCES sets(id);
ALTER TABLE works ADD COLUMN IF NOT EXISTS minutes int NOT NULL DEFAULT 0;
ALTER TABLE works ADD COLUMN IF NOT EXISTS started_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS works_set_student ON works(set_id,student_id);
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS pending boolean NOT NULL DEFAULT false;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS manual_points jsonb;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS task_comments jsonb;
ALTER TABLE sets ADD COLUMN IF NOT EXISTS max_attempts int NOT NULL DEFAULT 1 CHECK(max_attempts BETWEEN 1 AND 10);
ALTER TABLE sets ADD COLUMN IF NOT EXISTS feedback text NOT NULL DEFAULT 'each' CHECK(feedback IN ('each','last','never'));
ALTER TABLE works ADD COLUMN IF NOT EXISTS max_attempts int NOT NULL DEFAULT 1 CHECK(max_attempts BETWEEN 1 AND 10);
ALTER TABLE works ADD COLUMN IF NOT EXISTS feedback text NOT NULL DEFAULT 'each' CHECK(feedback IN ('each','last','never'));
ALTER TABLE works ADD COLUMN IF NOT EXISTS current_attempt int NOT NULL DEFAULT 1;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS attempt_no int NOT NULL DEFAULT 1;
ALTER TABLE attempts DROP CONSTRAINT IF EXISTS attempts_pkey;
CREATE UNIQUE INDEX IF NOT EXISTS attempts_work_number ON attempts(work_id,attempt_no);


ALTER TABLE users DROP CONSTRAINT IF EXISTS users_theme_check;
ALTER TABLE users ADD CONSTRAINT users_theme_check CHECK(theme IN ('system','dark','light'));
ALTER TABLE users ALTER COLUMN theme SET DEFAULT 'system';
CREATE TABLE IF NOT EXISTS studios(
 owner bigint PRIMARY KEY REFERENCES users(id), zone text NOT NULL DEFAULT 'Europe/Moscow',
 subject text NOT NULL DEFAULT '', rate bigint NOT NULL DEFAULT 0 CHECK(rate>=0), duration int NOT NULL DEFAULT 60 CHECK(duration BETWEEN 5 AND 720),
 step int NOT NULL DEFAULT 30, day_start int NOT NULL DEFAULT 8, day_end int NOT NULL DEFAULT 21,
 size int NOT NULL DEFAULT 0, onboarded boolean NOT NULL DEFAULT false, revision bigint NOT NULL DEFAULT 0,
 trial_end timestamptz NOT NULL DEFAULT now()+interval '14 days', paid_until timestamptz, plan text,
 created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
INSERT INTO studios(owner,onboarded) SELECT id,true FROM users WHERE role='teacher' ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS pupils(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, owner bigint NOT NULL REFERENCES studios(owner),
 account bigint REFERENCES users(id), name text NOT NULL, subject text NOT NULL, rate bigint NOT NULL CHECK(rate>=0),
 duration int NOT NULL CHECK(duration BETWEEN 5 AND 720), info jsonb NOT NULL DEFAULT '{}',
 archived boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner,id), UNIQUE(owner,account)
);
INSERT INTO pupils(owner,account,name,subject,rate,duration)
 SELECT teacher_id,student_id,u.name,s.subject,s.rate,s.duration FROM roster JOIN users u ON u.id=student_id JOIN studios s ON s.owner=teacher_id ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS lessons(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, owner bigint NOT NULL, pupil bigint NOT NULL,
 series text NOT NULL, starts timestamptz NOT NULL, duration int NOT NULL CHECK(duration BETWEEN 5 AND 720),
 subject text NOT NULL, price bigint NOT NULL CHECK(price>=0), info jsonb NOT NULL,
 state text NOT NULL CHECK(state IN ('planned','moved','done','cancelled','student_cancelled','missed')),
 created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
 FOREIGN KEY(owner,pupil) REFERENCES pupils(owner,id), UNIQUE(owner,pupil,id)
);
CREATE INDEX IF NOT EXISTS lesson_times ON lessons(owner,starts);
CREATE INDEX IF NOT EXISTS lesson_series ON lessons(owner,series);
CREATE TABLE IF NOT EXISTS ledger(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, owner bigint NOT NULL,pupil bigint NOT NULL, lesson bigint,
 kind text NOT NULL CHECK(kind IN ('charge','payment','refund','credit','debit')), amount bigint NOT NULL CHECK(amount<>0),
 method text NOT NULL DEFAULT '', note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(owner,pupil) REFERENCES pupils(owner,id), FOREIGN KEY(owner,pupil,lesson) REFERENCES lessons(owner,pupil,id),
 UNIQUE(lesson), CHECK((kind='charge')=(lesson IS NOT NULL)), CHECK((amount>0)=(kind IN ('payment','credit')))
);
CREATE INDEX IF NOT EXISTS ledger_owner ON ledger(owner,pupil,created_at);
CREATE TABLE IF NOT EXISTS changes(
 owner bigint REFERENCES studios(owner), actor bigint REFERENCES users(id), request text, fingerprint text NOT NULL,
 event text NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,request)
);
CREATE TABLE IF NOT EXISTS lesson_history(
 owner bigint NOT NULL, lesson bigint REFERENCES lessons(id), snapshot jsonb NOT NULL, created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS history_owner ON lesson_history(owner,lesson);
CREATE TABLE IF NOT EXISTS product_events(
 actor bigint REFERENCES users(id), event text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_time ON product_events(created_at,event);

ALTER TABLE users ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS account_links(
 actor bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE, email text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('verify','reset')), hash text NOT NULL UNIQUE,
 expires timestamptz NOT NULL, PRIMARY KEY(actor,kind)
);

CREATE TABLE IF NOT EXISTS tutor_pages(
 owner bigint PRIMARY KEY REFERENCES studios(owner) ON DELETE CASCADE,
 slug text NOT NULL UNIQUE,
 profile jsonb NOT NULL,
 published boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS pupil_invitations(
 owner bigint NOT NULL, pupil bigint PRIMARY KEY, token_hash text NOT NULL UNIQUE,
 issued_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 used_at timestamptz, FOREIGN KEY(owner,pupil) REFERENCES pupils(owner,id),
 CHECK(expires_at>issued_at)
);

CREATE TABLE IF NOT EXISTS trials(id bigserial PRIMARY KEY,owner bigint NOT NULL REFERENCES studios(owner),starts timestamptz NOT NULL,duration int NOT NULL,guest text,email text,booked timestamptz,UNIQUE(owner,starts));



CREATE TABLE IF NOT EXISTS bot_links(owner bigint PRIMARY KEY REFERENCES studios(owner),secret text UNIQUE,chat bigint UNIQUE,ru boolean NOT NULL,created timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS bot_sent(owner bigint,kind text,event bigint,starts timestamptz,PRIMARY KEY(owner,kind,event,starts));

CREATE TABLE IF NOT EXISTS traffic(owner bigint REFERENCES studios(owner),source text NOT NULL,booked boolean NOT NULL DEFAULT false,at_time timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS traffic_day ON traffic(owner,at_time);

ALTER TABLE users ADD COLUMN IF NOT EXISTS remind_minutes int NOT NULL DEFAULT 30;
CREATE TABLE IF NOT EXISTS plan_requests(id bigserial PRIMARY KEY,owner bigint REFERENCES studios(owner),plan text NOT NULL,months int NOT NULL,amount bigint NOT NULL,status text NOT NULL DEFAULT 'pending',created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_plan ON plan_requests(owner) WHERE status='pending';
CREATE TABLE IF NOT EXISTS video_keys(owner bigint REFERENCES users(id) ON DELETE CASCADE,provider text,secret bytea NOT NULL,PRIMARY KEY(owner,provider));
CREATE TABLE IF NOT EXISTS campaigns(owner bigint REFERENCES users(id),code text,discount int NOT NULL CHECK(discount BETWEEN 1 AND 90),active boolean DEFAULT true,PRIMARY KEY(owner,code));
ALTER TABLE trials ADD COLUMN IF NOT EXISTS promo text NOT NULL DEFAULT '';
ALTER TABLE trials ADD COLUMN IF NOT EXISTS discount int NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS packs(id bigserial PRIMARY KEY,owner bigint NOT NULL,pupil bigint NOT NULL,total int NOT NULL,left_count int NOT NULL CHECK(left_count BETWEEN 0 AND total),balance bigint NOT NULL CHECK(balance>=0),FOREIGN KEY(owner,pupil) REFERENCES pupils(owner,id));
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS pack bigint REFERENCES packs(id);

ALTER TABLE media ADD COLUMN IF NOT EXISTS size_bytes bigint NOT NULL DEFAULT 5242880;
CREATE INDEX IF NOT EXISTS media_owner ON media(teacher_id);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version text;
ALTER TABLE trials ADD COLUMN IF NOT EXISTS consent_version text;
ALTER TABLE tutor_pages ADD COLUMN IF NOT EXISTS publication_version text;
ALTER TABLE tutor_pages ADD COLUMN IF NOT EXISTS publication_at timestamptz;
ALTER TABLE tutor_pages ADD COLUMN IF NOT EXISTS withdrawn_at timestamptz;

CREATE TABLE IF NOT EXISTS test_orders(
 id text PRIMARY KEY, owner bigint NOT NULL REFERENCES studios(owner), request text NOT NULL,
 plan text NOT NULL, months int NOT NULL CHECK(months IN (1,12)), amount bigint NOT NULL CHECK(amount>0),
 shop text NOT NULL, payment text UNIQUE, status text NOT NULL DEFAULT 'created' CHECK(status IN ('created','pending','succeeded','canceled')),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(owner,request)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_active boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_secret bytea;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_session text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_until timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_step bigint NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS recovery_codes(account bigint REFERENCES users(id) ON DELETE CASCADE,hash text,PRIMARY KEY(account,hash));

ALTER TABLE sessions ADD COLUMN IF NOT EXISTS session_id bigserial;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS device text NOT NULL DEFAULT '—';
CREATE UNIQUE INDEX IF NOT EXISTS session_public_id ON sessions(session_id);
CREATE TABLE IF NOT EXISTS security_log(id bigserial PRIMARY KEY,account bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,event text NOT NULL,device text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS security_by_user ON security_log(account,id DESC);

ALTER TABLE users ADD COLUMN IF NOT EXISTS closed_at timestamptz;

ALTER TABLE trials ADD COLUMN IF NOT EXISTS withdrawal text;
CREATE UNIQUE INDEX IF NOT EXISTS trial_withdrawal ON trials(withdrawal) WHERE withdrawal IS NOT NULL;

CREATE SEQUENCE IF NOT EXISTS lead_number;
ALTER TABLE trials ADD COLUMN IF NOT EXISTS lead bigint;
UPDATE trials SET lead=nextval('lead_number') WHERE guest IS NOT NULL AND lead IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS lead_id ON trials(lead);
ALTER TABLE trials ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT '';
ALTER TABLE trials ADD COLUMN IF NOT EXISTS memo text NOT NULL DEFAULT '';
ALTER TABLE trials ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'new' CHECK(stage IN ('new','confirmed','attended','linked','won','lost'));
ALTER TABLE trials ADD COLUMN IF NOT EXISTS pupil bigint;
ALTER TABLE trials ADD COLUMN IF NOT EXISTS pack bigint REFERENCES packs(id);
ALTER TABLE trials ADD COLUMN IF NOT EXISTS sale bigint;
ALTER TABLE trials ADD COLUMN IF NOT EXISTS sold_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS open_offer ON trials(owner,pupil) WHERE stage='linked';
