create extension if not exists pg_cron with schema pg_catalog;

-- Existing entries have no timestamp and start their retention period here.
alter table apps.lesson_audio
  add column created_at timestamptz not null default now();

create index lesson_audio_created_at_idx on apps.lesson_audio (created_at);

-- 18:00 UTC is 03:00 the next day in Seoul.
select cron.schedule(
  'josephine-lesson-audio-retention',
  '0 18 * * *',
  $$delete from apps.lesson_audio where created_at < now() - interval '1 month'$$
);
