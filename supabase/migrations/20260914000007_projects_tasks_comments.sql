-- 0007_projects_tasks_comments.sql
-- Projects, tasks, comments tables and workspace consistency triggers

create table public.projects (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name         text not null check (length(btrim(name)) between 1 and 120),
  description  text not null default '',
  created_by   uuid references public.profiles(id) on delete set null,
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index projects_workspace_idx on public.projects (workspace_id) where archived_at is null;
create index projects_workspace_all_idx on public.projects (workspace_id);

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id   uuid not null references public.projects(id)   on delete cascade,
  title        text not null check (length(btrim(title)) between 1 and 200),
  status       text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  assignee_id  uuid references public.profiles(id) on delete set null,
  due_on       date,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index tasks_workspace_idx on public.tasks (workspace_id);
create index tasks_project_idx   on public.tasks (project_id, status);
create index tasks_assignee_idx  on public.tasks (assignee_id) where assignee_id is not null;

create table public.comments (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id      uuid not null references public.tasks(id)      on delete cascade,
  body         text not null check (length(btrim(body)) > 0),
  author_id    uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);

create index comments_workspace_idx on public.comments (workspace_id);
create index comments_task_idx      on public.comments (task_id);

-- Enforce task workspace matches project workspace
create or replace function public.enforce_task_workspace() returns trigger
language plpgsql set search_path = '' as $$
declare v_ws uuid;
begin
  select workspace_id into v_ws from public.projects where id = new.project_id;
  if v_ws is null or v_ws <> new.workspace_id then
    raise exception 'task workspace_id must match its project''s workspace';
  end if;
  return new;
end $$;

drop trigger if exists tasks_workspace_consistency on public.tasks;
create trigger tasks_workspace_consistency
  before insert or update on public.tasks
  for each row execute function public.enforce_task_workspace();
