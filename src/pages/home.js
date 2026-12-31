// 홈: 인사, 오늘 수업, 새 글, 단톡 미리보기
import { isAdmin } from '../auth.js';
import { supabase } from '../supabase.js';
import { el, errorBox, formatDate, formatDateTime, loading, message, today } from '../ui.js';
import { callWorker, fetchTimetable, todayIndex } from '../timetable.js';

export const title = '홈';

export function render(view, ctx) {
  const name = isAdmin(ctx.user) ? '선생님' : `${ctx.user.nickname ?? ctx.user.username}님`;
  const lessons = el('div', {}, loading());
  const posts = el('div', {}, loading());
  const talk = el('div', {}, loading());
  const section = (href, heading, body) => el('section', { class: 'card' }, el('h2', {}, el('a', { href }, `${heading} ›`)), body);

  view.append(
    el('div', { class: 'hello' }, el('h1', {}, `안녕하세요, ${name}!`), el('p', {}, `오늘은 ${formatDate(today())}이에요.`)),
    el('div', { class: 'home-cards' }, section('#/schedule', '오늘 수업', lessons), section('#/board', '새 글', posts), section('#/chat', '단톡', talk)),
  );
  view.append(el('p', { class: 'row-meta' }, '개인정보 처리방침이 2026년 12월 31일에 바뀌었어요. ', el('a', { href: '#/privacy' }, '바뀐 내용 보기')));
  if (!ctx.user.nickname) view.append(el('p', { class: 'ok' }, '아직 별명이 없어요. ', el('a', { href: '#/me' }, '별명 정하기')));

  fetchTimetable().then(({ data, error }) => {
    if (error) return lessons.replaceChildren(errorBox(error));
    const now = todayIndex();
    const rows = now < 0 ? [] : data.rows.filter((row) => row.cells?.[now]);
    lessons.replaceChildren(
      rows.length
        ? el('ul', { class: 'list' }, rows.map((row) => el('li', {}, `${row.label} · ${row.cells[now]}`)))
        : message(now < 0 ? '오늘은 수업이 없는 날이에요.' : '아직 올라온 시간표가 없어요.'),
    );
  });

  supabase
    .from('posts')
    .select('id, title, created_at')
    .order('created_at', { ascending: false })
    .limit(5)
    .then(({ data, error }) => {
      if (error) return posts.replaceChildren(errorBox(error));
      posts.replaceChildren(
        data.length
          ? el('ul', { class: 'list' }, data.map((post) => el('li', {}, el('a', { href: `#/board/${post.id}` }, post.title), el('div', { class: 'row-meta' }, formatDateTime(post.created_at)))))
          : message('아직 글이 없어요.'),
      );
    });

  callWorker('/chat')
    .then(({ messages }) => {
      talk.replaceChildren(
        messages.length ? el('ul', { class: 'list' }, messages.slice(-4).map((m) => el('li', {}, el('strong', {}, m.name), ` ${m.text}`))) : message('아직 대화가 없어요.'),
      );
    })
    .catch((error) => talk.replaceChildren(errorBox(error)));
}
