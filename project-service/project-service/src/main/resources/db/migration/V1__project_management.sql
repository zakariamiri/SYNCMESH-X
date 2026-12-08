-- Workspace and user are logical references owned by other services.
create table project.projects (
 id uuid primary key,workspace_id uuid not null,name varchar(120) not null,
 description varchar(1000) not null default '',status varchar(16) not null check(status in ('ACTIVE','ARCHIVED')),
 created_by uuid not null,creator_name varchar(100) not null,
 created_at timestamp(6) with time zone not null,updated_at timestamp(6) with time zone not null,version bigint not null default 0
);
create index projects_workspace_status_created_idx on project.projects(workspace_id,status,created_at);
create index projects_workspace_updated_idx on project.projects(workspace_id,updated_at);
