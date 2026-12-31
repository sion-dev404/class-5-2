// 시간표 읽기·그리기
import { supabase } from './supabase.js';
import { TIMETABLE_WORKER_URL } from './config.js';
import { el } from './ui.js';

export const DAYS = ['월', '화', '수', '목', '금'];

// Cloudflare 일꾼에게 로그인 토큰을 붙여 요청
export async function callWorker(path, options = {}) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(TIMETABLE_WORKER_URL + path, {
    ...options,
    headers: { Authorization: `Bearer ${data.session?.access_token}`, ...options.headers },
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(result.error ?? `서버 오류 (${res.status})`);
  return result;
}

export async function fetchTimetable() {
  try {
    return { data: await callWorker('/timetable'), error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export function saveTimetable(rows) {
  return callWorker('/timetable', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows }) });
}

// 오늘 요일 칸 번호 (주말이면 -1)
export function todayIndex(date = new Date()) {
  const day = date.getDay();
  return day >= 1 && day <= 5 ? day - 1 : -1;
}

export function timetableView(rows) {
  const now = todayIndex();
  const mark = (i) => (i === now ? 'today' : null);
  return el(
    'div',
    { class: 'table-wrap' },
    el(
      'table',
      { class: 'timetable' },
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, '교시'), DAYS.map((day, i) => el('th', { scope: 'col', class: mark(i) }, day)))),
      el(
        'tbody',
        {},
        rows.map((row) =>
          el(
            'tr',
            {},
            el('th', { scope: 'row' }, row.label, row.time ? el('span', { class: 'time' }, row.time) : null),
            DAYS.map((_, i) => el('td', { class: mark(i) }, row.cells?.[i] ?? '')),
          ),
        ),
      ),
    ),
  );
}
