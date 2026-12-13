alter table apps.student_memberships add column device_hash text unique;
alter table apps.conversation_progress add column coins smallint not null default 0 check (coins between 0 and 5);
