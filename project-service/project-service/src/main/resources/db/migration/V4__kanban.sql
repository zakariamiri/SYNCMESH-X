-- All foreign keys stay inside the Project Service schema.
create table project.boards (
 id uuid primary key, project_id uuid not null unique references project.projects(id),
 name varchar(120) not null, updated_at timestamp(6) with time zone not null, version bigint not null default 0,
 unique(id,project_id)
);
create table project.board_columns (
 id uuid primary key, board_id uuid not null references project.boards(id),
 name varchar(80) not null, color varchar(7) not null, position integer not null,
 completed boolean not null default false, unique(id,board_id)
);
create index board_column_order_idx on project.board_columns(board_id,position);
create table project.tasks (
 id uuid primary key, project_id uuid not null references project.projects(id),
 board_id uuid not null references project.boards(id), column_id uuid not null,
 title varchar(200) not null, description varchar(10000) not null,
 priority varchar(10) not null check(priority in ('LOW','MEDIUM','HIGH','URGENT')),
 position integer not null, due_date date, archived boolean not null default false,
 created_by uuid not null, created_at timestamp(6) with time zone not null,
 updated_at timestamp(6) with time zone not null, version bigint not null default 0,
 foreign key(column_id,board_id) references project.board_columns(id,board_id),
 foreign key(board_id,project_id) references project.boards(id,project_id)
);
create index task_project_order_idx on project.tasks(project_id,archived,column_id,position);
create index task_due_idx on project.tasks(project_id,due_date);
create index task_title_idx on project.tasks(project_id,title);
create table project.task_assignees (
 id uuid primary key, task_id uuid not null references project.tasks(id) on delete cascade,
 user_id uuid not null, workspace_joined_at timestamp(6) with time zone not null,
 assigned_at timestamp(6) with time zone not null, assigned_by uuid not null,
 unique(task_id,user_id)
);
create index task_assignee_user_idx on project.task_assignees(user_id,task_id);
create table project.task_labels (
 task_id uuid not null references project.tasks(id) on delete cascade,
 name varchar(32) not null, primary key(task_id,name)
);
create table project.task_comments (
 id uuid primary key, task_id uuid not null references project.tasks(id) on delete cascade,
 author_id uuid not null, author_name varchar(100) not null, content varchar(4000) not null,
 created_at timestamp(6) with time zone not null, updated_at timestamp(6) with time zone not null,
 version bigint not null default 0
);
create index task_comment_page_idx on project.task_comments(task_id,created_at,id);
create table project.task_activities (
 id uuid primary key, task_id uuid not null references project.tasks(id) on delete cascade,
 actor_id uuid not null, actor_name varchar(100) not null, kind varchar(40) not null,
 description varchar(1000) not null, created_at timestamp(6) with time zone not null
);
create index task_activity_page_idx on project.task_activities(task_id,created_at,id);
create table project.task_resources (
 id uuid primary key, task_id uuid not null references project.tasks(id) on delete cascade,
 resource_id uuid not null, resource_type varchar(16) not null check(resource_type in ('DOCUMENT','FILE')),
 unique(task_id,resource_id,resource_type)
);
-- Written in the same transaction as the mutation. Delivery is disabled until a publisher is configured.
create table project.kanban_outbox (
 id uuid primary key, workspace_id uuid not null, project_id uuid not null,
 task_id uuid not null, recipient_id uuid not null, kind varchar(40) not null,
 task_title varchar(200) not null, resource_path varchar(500) not null,
 created_at timestamp(6) with time zone not null, delivered_at timestamp(6) with time zone,
 attempts integer not null default 0
);
create index kanban_pending_events_idx on project.kanban_outbox(delivered_at,created_at);
