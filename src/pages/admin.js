// 관리자: 가입 승인, 실명, 비밀번호, 계정 삭제, 접속 기록
import { api } from '../api.js';
import { el, errorBox, formatDateTime, loading, message, withBusy } from '../ui.js';

export const title = '학생 관리';

export async function render(view, ctx) {
  view.append(el('h1', {}, '학생 관리'), message('실명과 접속 기록은 선생님(관리자)에게만 보여요.', 'ok'));
  const box = el('div', {}, loading());
  view.append(box);
  let users, visits;
  try {
    ({ users, visits } = await api('/members'));
  } catch (error) {
    return box.replaceChildren(errorBox(error));
  }
  const status = el('div');
  const visit = new Map(visits.map((v) => [v.user_id, v]));
  const students = users.filter((u) => u.role !== 'admin');
  const pending = students.filter((u) => u.status === 'pending');

  const button = (label, className, task, ask) => {
    const b = el('button', { type: 'button', class: className }, label);
    b.addEventListener('click', () => {
      if (ask && !confirm(ask)) return;
      withBusy(b, () => task().catch((error) => status.replaceChildren(errorBox(error))));
    });
    return b;
  };
  const change = async (id, method, json) => {
    await api(`/members/${id}`, { method, json });
    ctx.refresh();
  };

  const card = (u) => {
    const name = el('input', { value: u.realName, maxlength: '20', placeholder: '실명', 'aria-label': `${u.username} 실명` });
    const logs = el('div');
    const seen = visit.get(u.id);
    return el('li', {},
      el('div', { class: 'item-head' }, el('strong', {}, u.username), u.email ? el('span', { class: 'badge later' }, u.email) : null,
        el('span', { class: 'row-meta' }, seen ? `접속 ${seen.count}번 · 마지막 ${formatDateTime(seen.last)}` : '접속 기록 없음')),
      name,
      el('div', { class: 'actions' },
        button('이름 저장', 'secondary small', () => change(u.id, 'PUT', { realName: name.value })),
        button('접속 기록', 'secondary small', async () => {
          const { logs: rows } = await api(`/members/${u.id}/logs`);
          logs.replaceChildren(el('ul', { class: 'list compact' }, rows.map((r) => el('li', { class: 'row-meta' }, `${formatDateTime(r.created_at)} · ${r.ip ?? '-'} · ${(r.user_agent ?? '').slice(0, 60)}`))));
        }),
        u.email ? null : button('비밀번호 바꾸기', 'secondary small', async () => {
          const password = prompt(`${u.username}의 새 비밀번호 (8자 이상)`);
          if (!password) return;
          await api(`/members/${u.id}`, { method: 'PUT', json: { password } });
          status.replaceChildren(message('비밀번호를 바꿨어요.', 'ok'));
        }),
        u.status === 'pending' && u.privacy_agreed_at ? button('승인', 'small', () => change(u.id, 'PUT', { status: 'approved' })) : null,
        button(u.status === 'pending' ? '거절(삭제)' : '계정 삭제', 'danger small', () => change(u.id, 'DELETE'), `${u.username} 계정을 지울까요? 글·댓글·기록도 모두 지워지고 되돌릴 수 없어요.`)),
      logs);
  };
  const section = (heading, list, empty) => el('section', { class: 'card' }, el('h2', {}, heading), list.length ? el('ul', { class: 'list' }, list.map(card)) : message(empty));

  box.replaceChildren(status, section(`가입 요청 ${pending.length}건`, pending, '새 가입 요청이 없어요.'), section(`학생 ${students.length - pending.length}명`, students.filter((u) => u.status !== 'pending'), '승인된 학생이 아직 없어요.'));
}
