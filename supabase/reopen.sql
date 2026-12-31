-- 재오픈 1단계: 시간표 표 만들기 (지우는 것 없음, 여러 번 실행해도 됨)
-- Supabase → SQL Editor → 전체 붙여넣고 Run



-- ---------------------------------------------------------------------
-- 시간표 : 한 줄뿐. 승인된 학생은 보기만, 고치기는 선생님만
-- ---------------------------------------------------------------------
create table if not exists public.timetable (
  id         smallint primary key default 1 check (id = 1),
  rows       jsonb not null default '[]'::jsonb check (jsonb_typeof(rows) = 'array'),
  updated_at timestamptz not null default now()
);
alter table public.timetable enable row level security;
revoke all on public.timetable from anon, authenticated;
grant select, insert, update on public.timetable to authenticated;
drop policy if exists "timetable: 보기" on public.timetable;
create policy "timetable: 보기" on public.timetable for select to authenticated using ((select public.can_use()));
drop policy if exists "timetable: 선생님 추가" on public.timetable;
create policy "timetable: 선생님 추가" on public.timetable for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "timetable: 선생님 고치기" on public.timetable;
create policy "timetable: 선생님 고치기" on public.timetable for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
