-- =====================================================================
-- 재오픈 2단계 (되돌릴 수 없습니다!)
--   관리자 계정만 남기고 모든 학생 계정과 모든 글·기록을 지웁니다.
--   선생님이 쓴 글·수업·숙제·급식·퀴즈도 지워집니다.
--   남는 것: 관리자 계정, 사이트 열기/닫기 설정 (시간표는 Cloudflare에 있어 영향 없음)
-- 관리자가 한 명도 없으면 아무것도 지우지 않고 멈춥니다.
-- =====================================================================
do $$
declare
  t text;
begin
  if not exists (select 1 from public.profiles where role = 'admin') then
    raise exception '관리자 계정이 없어요! 지우지 않고 멈춥니다.';
  end if;

  delete from auth.users u
  where not exists (select 1 from public.profiles p where p.id = u.id and p.role = 'admin');

  for t in
    select tablename from pg_tables
    where schemaname = 'public'
      and tablename not in ('profiles', 'student_names', 'site_settings', 'push_config')
  loop
    execute format('truncate table public.%I restart identity cascade', t);
  end loop;
end;
$$;

select username as 남은_계정, role as 역할 from public.profiles order by username;

-- 올렸던 사진·파일은 SQL로 지울 수 없어요. Supabase → Storage → attachments 에서 폴더를 지워 주세요.
