-- DentAlign schema. Plain PostgreSQL: runs on Supabase Free and on PGlite for local development.
create extension if not exists btree_gist;
create extension if not exists vector;

create table users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  email text not null unique check (email = lower(email)),
  phone text not null default '',
  password_hash text not null,
  role text not null default 'patient' check (role in ('patient', 'admin')),
  created_at timestamptz not null default now()
);

-- Only a hash of the session token is stored, so a leaked table cannot be used to sign in.
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create index on sessions (user_id);

create table services (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '',
  duration_min int not null check (duration_min between 15 and 240),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index services_active_name on services (lower(name)) where active;

create table dentists (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  bio text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table dentist_services (
  dentist_id uuid not null references dentists(id) on delete cascade,
  service_id uuid not null references services(id) on delete cascade,
  primary key (dentist_id, service_id)
);

-- weekday: 0 = Sunday. No row means the dentist does not work that day.
create table dentist_hours (
  dentist_id uuid not null references dentists(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  start_min int not null check (start_min between 0 and 1439),
  end_min int not null check (end_min between 1 and 1440),
  primary key (dentist_id, weekday),
  check (end_min > start_min)
);

create table dentist_time_off (
  id uuid primary key default gen_random_uuid(),
  dentist_id uuid not null references dentists(id) on delete cascade,
  from_date date not null,
  to_date date not null,
  reason text not null default '',
  check (to_date >= from_date)
);

create table appointments (
  id uuid primary key default gen_random_uuid(),
  -- Null once a patient deletes their account; the visit stays in the statistics.
  user_id uuid references users(id) on delete set null,
  service_id uuid not null references services(id),
  dentist_id uuid not null references dentists(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'cancelled', 'completed')),
  notes text not null default '' check (char_length(notes) <= 500),
  cancel_reason text not null default '',
  cancelled_by text check (cancelled_by in ('patient', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- The final guard against double booking: two active visits with one dentist can never overlap.
  constraint no_double_booking exclude using gist (
    dentist_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status in ('pending', 'approved'))
);
create index on appointments (user_id, starts_at);
create index on appointments (starts_at);
create index on appointments (status);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  body text not null default '',
  link text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references users(id) on delete set null,
  action text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index on audit_log (created_at desc);

create table rate_limits (
  key text primary key,
  count int not null,
  resets_at timestamptz not null
);

create table kb_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 120),
  category text not null default 'FAQ',
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table kb_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references kb_documents(id) on delete cascade,
  position int not null,
  content text not null,
  -- Null until embedded. Keyword search still finds the chunk.
  embedding vector(768),
  embedding_model text,
  tsv tsvector generated always as (to_tsvector('english', content)) stored
);
create index on kb_chunks (document_id);
create index on kb_chunks using gin (tsv);

create table chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  meta jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp()
);
create index on chat_messages (user_id, created_at);

-- The app talks to the database only from the server, as the table owner. Turning on row-level
-- security with no policies closes Supabase's public REST API: outside roles see no rows at all.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
