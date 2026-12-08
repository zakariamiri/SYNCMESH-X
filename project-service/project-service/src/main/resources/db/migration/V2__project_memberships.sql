-- Project service owns assignments; user/workspace identities stay logical references.
create table project.project_memberships (
 id uuid primary key,
 project_id uuid not null references project.projects(id) on delete cascade,
 user_id uuid not null,
 workspace_joined_at timestamp(6) with time zone not null,
 assigned_by uuid not null,
 assigned_at timestamp(6) with time zone not null,
 unique(project_id,user_id)
);
create index project_memberships_user_scope_idx on project.project_memberships(user_id,workspace_joined_at,project_id);
