-- Preserve actual trip dates while supporting explicit work-week assignment.
alter table public.trips add column if not exists work_week_start date;
notify pgrst, 'reload schema';
