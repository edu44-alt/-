-- 프로젝트와 할 일을 저장하는 기본 구조
-- Supabase Dashboard > SQL Editor에서 전체를 붙여 넣고 실행하세요.

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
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

-- 로그인 기능을 아직 사용하지 않는 현재 앱용 CRUD 권한
-- 나중에 로그인 기능을 추가하면 user_id와 사용자별 RLS 정책으로 교체하세요.
grant select, insert, update, delete on public.projects, public.tasks to anon, authenticated;

alter table public.projects enable row level security;
alter table public.tasks enable row level security;

drop policy if exists projects_public_crud on public.projects;
create policy projects_public_crud on public.projects
for all to anon, authenticated
using (true) with check (true);

drop policy if exists tasks_public_crud on public.tasks;
create policy tasks_public_crud on public.tasks
for all to anon, authenticated
using (true) with check (true);
