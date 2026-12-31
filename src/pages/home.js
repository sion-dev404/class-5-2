import { isAdmin } from '../auth.js';
import { CLASS_NAME } from '../config.js';
import { el, errorBox, formatDate, formatDateTime, loading, message, today } from '../ui.js';
import { DAYS, fetchTimetable, timetableView, todayIndex } from '../timetable.js';

export const title = '시간표';

export async function render(view, ctx) {
  const box = el('div', {}, loading());
  view.append(
    el('div', { class: 'page-head' }, el('h1', {}, `${CLASS_NAME} 시간표`), el('p', { class: 'row-meta' }, `오늘은 ${formatDate(today())}`)),
    box,
  );

  const { data, error } = await fetchTimetable();
  if (error) {
    box.replaceChildren(error.code === 'PGRST205' ? message('시간표를 준비하고 있어요.') : errorBox(error));
    return;
  }
  if (!data?.rows?.length) {
    box.replaceChildren(
      el(
        'section',
        { class: 'card' },
        message('아직 올라온 시간표가 없어요.'),
        isAdmin(ctx.user) ? el('a', { class: 'button', href: `${import.meta.env.BASE_URL}admin/` }, '시간표 올리러 가기') : null,
      ),
    );
    return;
  }

  const now = todayIndex();
  const todayList = data.rows.filter((row) => row.cells?.[now]);
  box.replaceChildren(
    el(
      'section',
      { class: 'card' },
      el('h2', {}, now < 0 ? '오늘은 수업이 없는 날이에요' : `오늘(${DAYS[now]}요일) 수업`),
      now >= 0 && todayList.length
        ? el('ol', { class: 'today-list' }, todayList.map((row) => el('li', {}, el('span', { class: 'row-meta' }, row.label), el('strong', {}, row.cells[now]))))
        : null,
    ),
    el('section', { class: 'card' }, el('h2', {}, '이번 주 시간표'), timetableView(data.rows), el('p', { class: 'row-meta' }, `고친 때: ${formatDateTime(data.updated_at)}`)),
  );
}
