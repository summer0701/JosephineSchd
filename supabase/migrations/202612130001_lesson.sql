begin;
create schema if not exists apps;
create table apps.lesson_teachers (auth_user_id uuid not null, class_id text not null, primary key(auth_user_id,class_id));
create table apps.student_memberships (
 student_id uuid primary key default gen_random_uuid(), auth_user_id uuid unique, class_id text not null, name text not null,
 active boolean not null default true, invite_hash text unique, expires_at timestamptz
);
create table apps.conversation_assignments (
 id uuid primary key default gen_random_uuid(), class_id text not null, week_start date not null, version int not null, source_hash text not null,
 published_at timestamptz default now(),unique(class_id,week_start,version)
);
create table apps.conversation_questions (
 assignment_id uuid references apps.conversation_assignments, question_id text, sort_order int not null, english text not null, korean text not null,
 primary key(assignment_id,question_id)
);
create table apps.lesson_enrollments (
 student_id uuid references apps.student_memberships, week_start date, assignment_id uuid references apps.conversation_assignments, primary key(student_id,week_start),unique(student_id,assignment_id)
);
create table apps.conversation_progress (
 student_id uuid,assignment_id uuid,question_id text,completed_at timestamptz default now(),primary key(student_id,assignment_id,question_id),
 foreign key(student_id,assignment_id) references apps.lesson_enrollments(student_id,assignment_id), foreign key(assignment_id,question_id) references apps.conversation_questions
);
create table apps.conversation_attempts (
 student_id uuid,assignment_id uuid,question_id text,attempt_no int check(attempt_no in (1,2,3)),request_id uuid unique not null,
 status text not null check(status in ('working','pending','done')),transcript text,duration_ms int,result jsonb,updated_at timestamptz default now(),
 primary key(student_id,assignment_id,question_id,attempt_no),foreign key(student_id,assignment_id) references apps.lesson_enrollments(student_id,assignment_id),
 foreign key(assignment_id,question_id) references apps.conversation_questions
);
create table apps.student_assignment_analysis (
 student_id uuid,assignment_id uuid,summary jsonb not null,teacher_edit_ko text,updated_at timestamptz default now(),primary key(student_id,assignment_id),
 foreign key(student_id,assignment_id) references apps.lesson_enrollments(student_id,assignment_id)
);
create table apps.weekly_parent_reports (
 student_id uuid references apps.student_memberships,week_start date,source_hash text not null,summary_json jsonb not null,draft_ko text not null,edited_ko text,
 status text not null check(status in ('draft','reviewed','stale')),reviewed_by uuid,reviewed_at timestamptz,updated_at timestamptz default now(),primary key(student_id,week_start)
);
create table apps.provider_usage (id uuid primary key default gen_random_uuid(),provider text not null,units int not null,created_at timestamptz default now(),blocked_until timestamptz);
create index lesson_usage_time on apps.provider_usage(provider,created_at);
create table apps.lesson_audio (hash text primary key, content text not null);
do $$ declare n text;begin
 foreach n in array array['lesson_teachers','student_memberships','conversation_assignments','conversation_questions','lesson_enrollments','conversation_progress','conversation_attempts','student_assignment_analysis','weekly_parent_reports','provider_usage','lesson_audio'] loop
 execute format('alter table apps.%I enable row level security',n);
 execute format('revoke all on apps.%I from public, anon, authenticated',n);
 end loop;
end $$;
commit;
