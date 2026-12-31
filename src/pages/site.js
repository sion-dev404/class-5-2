// 관리자: 사이트 닫기/열기, 안내 문구, 학생 로그인 끊기
import { api } from '../api.js';
import { el, errorBox, formatDateTime, loading, message, withBusy } from '../ui.js';

export const title = '사이트';

export async function render(view, ctx) {
  view.append(el('h1', {}, '사이트 열기 · 닫기'));
  const box = el('div', {}, loading());
  view.append(box);
  let site;
  try {
    site = await api('/site');
  } catch (error) {
    return box.replaceChildren(errorBox(error));
  }
  const status = el('div');
  const button = (label, className, task, ask) => {
    const b = el('button', { type: 'button', class: className }, label);
    b.addEventListener('click', () => {
      if (ask && !confirm(ask)) return;
      withBusy(b, () => task().catch((error) => status.replaceChildren(errorBox(error))));
    });
    return b;
  };
  const notice = el('textarea', { id: 'site-notice', maxlength: '300', rows: '3' }, site.notice);
  box.replaceChildren(
    el('section', { class: 'card' },
      el('h2', {}, site.closed ? '지금: 학생에게 닫혀 있음' : '지금: 학생에게 열려 있음'),
      el('p', { class: 'row-meta' }, `마지막으로 바꾼 때: ${formatDateTime(site.updated_at)}`),
      button(site.closed ? '학생에게 다시 열기' : '학생에게 사이트 닫기', site.closed ? 'big' : 'big danger-solid', async () => { await api('/site', { method: 'PUT', json: { closed: !site.closed } }); ctx.refresh(); }, site.closed ? '학생에게 다시 열까요?' : '학생에게 사이트를 닫을까요?')),
    el('section', { class: 'card' }, el('label', { for: 'site-notice' }, '폐쇄 화면 안내 문구'), notice,
      el('div', { class: 'actions' }, button('안내 문구 저장', 'secondary', async () => { await api('/site', { method: 'PUT', json: { notice: notice.value } }); status.replaceChildren(message('저장했어요.', 'ok')); }))),
    el('section', { class: 'card' }, el('h2', {}, '계정 도용 대응'),
      button('학생 로그인 모두 끊기', 'danger', async () => { const { count } = await api('/site/signout', { method: 'POST' }); status.replaceChildren(message(`학생 로그인 ${count}개를 끊었어요.`, 'ok')); }, '모든 학생의 로그인을 끊을까요?')),
    status,
  );
}
