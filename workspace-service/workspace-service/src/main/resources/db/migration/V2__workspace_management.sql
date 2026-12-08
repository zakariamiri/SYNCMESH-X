create table workspace.workspaces (
    id uuid primary key,
    owner_id uuid not null references workspace.profiles(id),
    name varchar(120) not null,
    description varchar(1000) not null default '',
    color varchar(16) not null,
    icon varchar(16) not null,
    archived boolean not null default false,
    created_at timestamp with time zone not null,
    updated_at timestamp with time zone not null,
    version bigint not null default 0
);
create table workspace.memberships (
    id uuid primary key,
    workspace_id uuid not null references workspace.workspaces(id) on delete cascade,
    user_id uuid not null references workspace.profiles(id),
    role varchar(16) not null check (role in ('OWNER','ADMIN','MEMBER','VIEWER')),
    joined_at timestamp with time zone not null,
    unique (workspace_id, user_id)
);
create index memberships_user_idx on workspace.memberships(user_id);
create table workspace.invitations (
    id uuid primary key,
    workspace_id uuid not null references workspace.workspaces(id) on delete cascade,
    email varchar(254) not null,
    role varchar(16) not null check (role in ('ADMIN','MEMBER','VIEWER')),
    status varchar(16) not null check (status in ('PENDING','ACCEPTED','DECLINED','CANCELLED')),
    invited_by uuid not null,
    created_at timestamp with time zone not null,
    expires_at timestamp with time zone not null,
    unique (workspace_id, email)
);
create index invitations_recipient_idx on workspace.invitations(email, status, expires_at);
