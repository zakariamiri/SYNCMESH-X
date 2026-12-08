alter table project.projects add column progress integer;
alter table project.projects add constraint project_progress_bounds check (progress is null or progress between 0 and 100);
