-- 프로젝트와 할 일을 저장하는 기본 구조
-- Supabase Dashboard > SQL Editor에서 전체를 붙여 넣고 실행하세요.

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  assignee text not null default '',
  due_date date,
  status text not null default '할 일' check (status in ('할 일', '진행 중', '완료')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_project_id_idx on public.tasks(project_id);
create index if not exists tasks_due_date_idx on public.tasks(due_date);

-- 기존 projects 표에도 소유자 열을 추가합니다. 기존에 로그인 없이 만든 행은
-- 보안을 위해 로그인 후 자동으로 보이지 않으므로 필요한 경우 소유자를 지정해 주세요.
alter table public.projects add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.projects alter column user_id set default auth.uid();
create index if not exists projects_user_id_idx on public.projects(user_id);

-- updated_at을 자동으로 갱신하는 함수와 트리거
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

revoke all on public.projects, public.tasks from anon;
grant select, insert, update, delete on public.projects, public.tasks to authenticated;

alter table public.projects enable row level security;
alter table public.tasks enable row level security;

drop policy if exists projects_public_crud on public.projects;
drop policy if exists projects_owner_crud on public.projects;
create policy projects_owner_crud on public.projects
for all to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists tasks_public_crud on public.tasks;
drop policy if exists tasks_owner_crud on public.tasks;
create policy tasks_owner_crud on public.tasks
for all to authenticated
using (exists (select 1 from public.projects where projects.id = tasks.project_id and projects.user_id = auth.uid()))
with check (exists (select 1 from public.projects where projects.id = tasks.project_id and projects.user_id = auth.uid()));
