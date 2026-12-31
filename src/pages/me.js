import { api } from '../api.js';
import { forgetUser, isAdmin } from '../auth.js';
import { el, errorBox, message, withBusy } from '../ui.js';

export const title = '내 정보';

function form(fields, label, task) {
  const status = el('div');
  const button = el('button', { type: 'submit' }, label);
  const node = el('form', { class: 'card' }, fields, status, button);
  node.addEventListener('submit', (event) => {
    event.preventDefault();
    withBusy(button, async () => {
      try {
        await task();
        status.replaceChildren(message('저장했어요.', 'ok'));
      } catch (error) {
        status.replaceChildren(errorBox(error));
      }
    });
  });
  return node;
}

export function render(view, ctx) {
  const { user } = ctx;
  const nickname = el('input', { id: 'nickname', maxlength: '10', value: user.nickname, placeholder: '비워 두면 아이디가 보여요' });
  const old = el('input', { id: 'pw-old', type: 'password', autocomplete: 'current-password' });
  const next = el('input', { id: 'pw-new', type: 'password', autocomplete: 'new-password', placeholder: '8자 이상' });
  view.append(
    el('h1', {}, '내 정보'),
    el('dl', { class: 'card info' }, el('dt', {}, '아이디'), el('dd', {}, user.username), el('dt', {}, '역할'), el('dd', {}, isAdmin(user) ? '관리자(선생님)' : '학생')),
    form([el('label', { for: 'nickname' }, '별명 (10자 이내)'), nickname, message('진짜 이름은 쓰지 않아요.', 'warn')], '별명 저장', async () => {
      await api('/me', { method: 'PUT', json: { nickname: nickname.value } });
      forgetUser();
    }),
    user.email ? '' : form([el('label', { for: 'pw-old' }, '지금 비밀번호'), old, el('label', { for: 'pw-new' }, '새 비밀번호'), next], '비밀번호 바꾸기', async () => {
      await api('/me/password', { method: 'PUT', json: { old: old.value, next: next.value } });
      old.value = next.value = '';
    }),
  );
}
