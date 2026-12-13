-- Only after backing up the lesson records.
begin;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'josephine-lesson-audio-retention';
  end if;
end;
$$;
drop table apps.lesson_audio, apps.provider_usage, apps.weekly_parent_reports, apps.student_assignment_analysis, apps.conversation_attempts, apps.conversation_progress, apps.lesson_enrollments, apps.conversation_questions, apps.conversation_assignments, apps.student_memberships, apps.lesson_teachers;
commit;
